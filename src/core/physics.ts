import type {
  AmbientBird,
  AmbientParticle,
  CalligraphicWhisper,
  GameMode,
  GhostSample,
  HeroAfterimage,
  HudSnapshot,
  InputState,
  RunState,
  ShootingStar,
  StageDefinition,
  WorldId,
} from './types.ts';
import { createScarf, resetScarf, updateScarf } from './scarf.ts';
import {
  createDamageNumberPool,
  createOrbPool,
  createSlashPool,
  shatterNearbyGroundEnemies,
  spawnSlashArc,
  updateEnemiesAndOrbs,
} from './enemies.ts';
import { createCamera, updateCamera } from '../render/camera.ts';
import { sampleRibbonY, sampleTerrain, createTerrainSpan } from '../world/terrain.ts';
import { WORLD_PALETTES } from '../world/palettes.ts';
import { appendEndlessChunk } from '../world/endless.ts';

export const FIXED_DT = 1 / 120;
export const RUNNER_HALF_W = 0.28;
export const RUNNER_STAND_H = 1.62;
export const RUNNER_SLIDE_H = 0.78;

const GRAVITY = -41.0;
const APEX_GRAVITY = -23.0;
const GLIDE_MAX_FALL = -2.6;
const JUMP_VY = 16.0;
const DOUBLE_JUMP_VY = 14.5;
const DIVE_VY = -28.0;
const DASH_DURATION = 0.22;
const DASH_COOLDOWN = 0.80;
const DASH_SPEED_BONUS = 15.5;
const COYOTE_TIME = 0.13;
const JUMP_BUFFER_TIME = 0.14;
const DASH_BUFFER_TIME = 0.12;
const BRIDGE_GRACE_TIME = 0.44;
const PARTICLE_POOL_SIZE = 260;
const AFTERIMAGE_POOL_SIZE = 10;
const BIRD_POOL_SIZE = 18;
const WHISPER_POOL_SIZE = 6;
const SHOOTING_STAR_POOL_SIZE = 4;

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

function createAfterimagePool(): HeroAfterimage[] {
  const pool: HeroAfterimage[] = [];
  for (let i = 0; i < AFTERIMAGE_POOL_SIZE; i++) {
    pool.push({
      active: false,
      x: 0,
      y: 0,
      leanAngle: 0,
      spinAngle: 0,
      sliding: false,
      gliding: false,
      life: 0,
      maxLife: 0.28,
    });
  }
  return pool;
}

function createBirdPool(startX: number, startY: number): AmbientBird[] {
  const pool: AmbientBird[] = [];
  for (let i = 0; i < BIRD_POOL_SIZE; i++) {
    const initial = i < 7;
    pool.push({
      active: initial,
      x: startX + 10 + i * 6.4,
      y: startY + 4.8 + (i % 4) * 1.15,
      z: -4.8 - (i % 5) * 1.8,
      vx: 4.8 + (i % 3) * 1.3,
      vy: 0.15,
      wingPhase: i * 1.1,
      scale: 0.28 + (i % 3) * 0.06,
    });
  }
  return pool;
}

function createWhisperPool(): CalligraphicWhisper[] {
  const pool: CalligraphicWhisper[] = [];
  for (let i = 0; i < WHISPER_POOL_SIZE; i++) {
    pool.push({ active: false, text: '', x: 0, y: 0, life: 0, maxLife: 1.15 });
  }
  return pool;
}

function createShootingStarPool(): ShootingStar[] {
  const pool: ShootingStar[] = [];
  for (let i = 0; i < SHOOTING_STAR_POOL_SIZE; i++) {
    pool.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 0.7 });
  }
  return pool;
}

export function spawnAfterimage(state: RunState): void {
  const r = state.runner;
  const g = state.afterimages[state.afterimageCursor];
  state.afterimageCursor = (state.afterimageCursor + 1) % state.afterimages.length;
  g.active = true;
  g.x = r.x;
  g.y = r.y;
  g.facing = r.facing;
  g.leanAngle = r.leanAngle;
  g.spinAngle = r.spinAngle;
  g.sliding = r.sliding;
  g.gliding = r.gliding;
  g.life = 0.26;
  g.maxLife = 0.26;
}

export function spawnWhisper(state: RunState, text: string, x: number, y: number): void {
  if (state.isTitleDemo) return;
  const w = state.whispers[state.whisperCursor];
  state.whisperCursor = (state.whisperCursor + 1) % state.whispers.length;
  w.active = true;
  w.text = text;
  w.x = x;
  w.y = y;
  w.life = 0.85;
  w.maxLife = 0.85;
}

export function spawnBirdFlock(state: RunState, originX: number, originY: number, count = 5): void {
  for (let i = 0; i < count; i++) {
    const b = state.birds[state.birdCursor];
    state.birdCursor = (state.birdCursor + 1) % state.birds.length;
    b.active = true;
    b.x = originX + (i - count * 0.5) * 1.1;
    b.y = originY + 1.4 + (i % 3) * 0.7;
    b.z = -3.4 - (i % 4) * 1.4;
    b.vx = state.runner.vx * 0.62 + 4.2 + i * 0.85;
    b.vy = 2.8 + (i % 2) * 1.2;
    b.wingPhase = i * 0.9;
    b.scale = 0.27 + (i % 3) * 0.06;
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
    grazed: false,
    collapseTimer: 0,
    collapsed: false,
    fallOffset: 0,
    ripple: 0,
    vx: s.kind === 'boulder' ? -(s.vx ?? 5.5) : 0,
    rot: 0,
  }));
  const shards = stage.shards.map((s) => ({
    ...s,
    collected: false,
    collectAnim: 0,
  }));

  const enemies = stage.enemies.map((e) => ({
    ...e,
    alive: true,
    hitAnim: 0,
    telegraphTimer: 0,
  }));

  const fasterBase = stage.baseSpeed + 2.6;

  return {
    mode: 'stage',
    phase: 'playing',
    worldId: stage.worldId,
    stageId: stage.id,
    stageName: stage.name,
    stageSubtitle: stage.subtitle,
    stageLength: stage.length,
    baseSpeed: fasterBase,
    zenMode: false,
    time: 0,
    distance: 0,
    score: 0,
    kills: 0,
    parries: 0,
    peakCombo: 1,
    comboPoints: 0,
    comboMultiplier: 0,
    comboTimer: 0,
    shardsCollected: 0,
    totalShards: shards.length,
    shardGoal: stage.shardGoal,
    shardStreak: 0,
    shardStreakTimer: 0,
    ringChain: 0,
    ringChainTimer: 0,
    trickCombo: 0,
    trickComboTimer: 0,
    somersaultsLanded: 0,
    flow: 0.22,
    peakFlow: 0.22,
    overdrive: false,
    overdriveTimer: 0,
    skyCycle: WORLD_PALETTES[stage.worldId].defaultSkyCycle,
    lightPulse: 0,
    hitstopTimer: 0,
    slowMoTimer: 0,
    runner: {
      x: startX,
      y: startY,
      vx: 0,
      vy: 0,
      facing: 1,
      safeX: startX,
      safeY: startY,
      grounded: true,
      groundSlope: startTerrain.slope,
      sliding: false,
      diving: false,
      gliding: false,
      inUpdraft: false,
      dashing: false,
      dashTimer: 0,
      dashCooldown: 0,
      slashTimer: 0,
      slashCooldown: 0,
      slashBufferTimer: 0,
      slashCombo: 0,
      swingId: 0,
      attackKind: 'none',
      grinding: false,
      grindStructureId: null,
      jumpsUsed: 0,
      coyoteTimer: COYOTE_TIME,
      jumpBufferTimer: 0,
      dashBufferTimer: 0,
      runPhase: 0,
      leanAngle: 0,
      spinAngle: 0,
      spinCount: 0,
      spinArmed: false,
      spinCompleted: false,
      squashX: 1,
      squashY: 1,
      invulnTimer: 0,
      wallKickTimer: 0,
      zenRescueTimer: 0,
      shieldPips: 3,
      hasShield: true,
      afterimageTimer: 0,
    },
    scarf: createScarf(startX, startY + 1.32),
    camera: createCamera(startX, startY),
    spans: stage.spans,
    structures,
    enemies,
    orbs: createOrbPool(),
    orbCursor: 0,
    slashes: createSlashPool(),
    slashCursor: 0,
    shards,
    landmarks: stage.landmarks,
    particles: createParticlePool(),
    particleCursor: 0,
    afterimages: createAfterimagePool(),
    afterimageCursor: 0,
    birds: createBirdPool(startX, startY),
    birdCursor: 7,
    shootingStars: createShootingStarPool(),
    whispers: createWhisperPool(),
    whisperCursor: 0,
    damageNumbers: createDamageNumberPool(),
    damageNumberCursor: 0,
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
    { x: 42, y: -1.6 },
  ]);

  const speed = isTitleDemo ? 15.2 : 18.0;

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
    baseSpeed: speed,
    zenMode: !isTitleDemo && zenMode,
    time: 0,
    distance: 0,
    score: 0,
    kills: 0,
    parries: 0,
    peakCombo: 1,
    comboPoints: 0,
    comboMultiplier: 0,
    comboTimer: 0,
    shardsCollected: 0,
    totalShards: 0,
    shardGoal: 0,
    shardStreak: 0,
    shardStreakTimer: 0,
    ringChain: 0,
    ringChainTimer: 0,
    trickCombo: 0,
    trickComboTimer: 0,
    somersaultsLanded: 0,
    flow: isTitleDemo ? 0.55 : 0.24,
    peakFlow: 0.24,
    overdrive: false,
    overdriveTimer: 0,
    skyCycle: WORLD_PALETTES[worldId].defaultSkyCycle,
    lightPulse: 0,
    hitstopTimer: 0,
    slowMoTimer: 0,
    runner: {
      x: startX,
      y: startY,
      vx: isTitleDemo ? speed : 0,
      vy: 0,
      facing: 1,
      safeX: startX,
      safeY: startY,
      grounded: true,
      groundSlope: 0,
      sliding: false,
      diving: false,
      gliding: false,
      inUpdraft: false,
      dashing: false,
      dashTimer: 0,
      dashCooldown: 0,
      slashTimer: 0,
      slashCooldown: 0,
      slashBufferTimer: 0,
      slashCombo: 0,
      swingId: 0,
      attackKind: 'none',
      grinding: false,
      grindStructureId: null,
      jumpsUsed: 0,
      coyoteTimer: COYOTE_TIME,
      jumpBufferTimer: 0,
      dashBufferTimer: 0,
      runPhase: 0,
      leanAngle: 0,
      spinAngle: 0,
      spinCount: 0,
      spinArmed: false,
      spinCompleted: false,
      squashX: 1,
      squashY: 1,
      invulnTimer: 0,
      wallKickTimer: 0,
      zenRescueTimer: 0,
      shieldPips: isTitleDemo ? 3 : 3,
      hasShield: !isTitleDemo,
      afterimageTimer: 0,
    },
    scarf: createScarf(startX, startY + 1.32),
    camera: createCamera(startX, startY),
    spans: [introSpan],
    structures: [
      { id: 2, kind: 'banner', x: 15, y: 0, width: 0.8, height: 3.4, ripple: 0 },
      { id: 3, kind: 'banner', x: 25, y: -0.4, width: 0.8, height: 3.4, ripple: 0 },
    ],
    enemies: [],
    orbs: createOrbPool(),
    orbCursor: 0,
    slashes: createSlashPool(),
    slashCursor: 0,
    shards: [],
    landmarks: [
      { x: 30, y: -3.2, kind: 'aqueduct', scale: 0.85, layer: 'far' },
      { x: 48, y: -2.6, kind: 'templeDome', scale: 0.92, layer: 'far' },
      { x: 14, y: -1.6, kind: 'ruinArch', scale: 0.82, layer: 'mid' },
      { x: 60, y: -2.0, kind: 'waterfall', scale: 1.0, layer: 'mid' },
    ],
    particles: createParticlePool(),
    particleCursor: 0,
    afterimages: createAfterimagePool(),
    afterimageCursor: 0,
    birds: createBirdPool(startX, startY),
    birdCursor: 7,
    shootingStars: createShootingStarPool(),
    whispers: createWhisperPool(),
    whisperCursor: 0,
    damageNumbers: createDamageNumberPool(),
    damageNumberCursor: 0,
    ghostPlayback: null,
    ghostRecording: [],
    ghostRecordTimer: 0,
    events: [],
    endlessCursorX: 42,
    endlessCursorY: -1.6,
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
  const ahead = sampleTerrain(state.spans, r.x + 2.6);
  const shouldJump = r.grounded && !ahead.solid;
  return {
    moveX: 1,
    jumpHeld: shouldJump || !r.grounded,
    jumpPressed: shouldJump,
    diveHeld: shouldSlide,
    dashPressed: false,
  };
}

export function registerTrick(state: RunState, label: string, flowGain: number, basePts = 150): void {
  addFlow(state, flowGain);
  state.trickCombo++;
  state.trickComboTimer = 4.2;
  state.comboMultiplier = Math.min(12, state.comboMultiplier + 1);
  if (state.comboMultiplier > state.peakCombo) {
    state.peakCombo = state.comboMultiplier;
  }
  state.comboPoints += basePts;
  state.comboTimer = 4.2;
  const suffix = state.comboMultiplier >= 2 ? ` · ×${state.comboMultiplier}` : '';
  spawnWhisper(state, `${label}${suffix}`, state.runner.x, state.runner.y + 2.35);
}

function bankCombo(state: RunState): void {
  if (state.comboPoints > 0 && state.comboMultiplier > 0) {
    const banked = state.comboPoints * state.comboMultiplier;
    state.score += banked;
    if (state.comboMultiplier >= 2) {
      state.events.push({ type: 'comboBank', points: banked });
    }
  }
  state.comboPoints = 0;
  state.comboMultiplier = 0;
  state.comboTimer = 0;
}

function addFlow(state: RunState, delta: number): void {
  const prev = state.flow;
  state.flow = Math.max(0, Math.min(1, state.flow + delta));
  if (state.flow > state.peakFlow) {
    state.peakFlow = state.flow;
  }
  if (!state.isTitleDemo && state.runner.shieldPips < 3 && prev < 0.55 && state.flow >= 0.55) {
    state.runner.shieldPips = Math.min(3, state.runner.shieldPips + 1);
    state.runner.hasShield = state.runner.shieldPips > 0;
    spawnWhisper(state, 'SHIELD RESTORED', state.runner.x, state.runner.y + 2.5);
  }
  if (!state.isTitleDemo && !state.overdrive && prev < 0.85 && state.flow >= 0.85) {
    state.overdrive = true;
    state.overdriveTimer = 7.5;
    state.runner.shieldPips = 3;
    state.runner.hasShield = true;
    state.lightPulse = 0.72;
    state.camera.warp = Math.max(state.camera.warp, 0.92);
    state.events.push({ type: 'overdrive' });
    spawnWhisper(state, 'SOLAR OVERDRIVE', state.runner.x, state.runner.y + 2.8);
    spawnBirdFlock(state, state.runner.x + 4, state.runner.y + 3, 6);
  }
}

export function stepRun(state: RunState, rawInput: InputState, rawDt: number): void {
  if (state.phase === 'paused' || state.phase === 'fallen') {
    return;
  }

  // Always capture player button presses even during hitstop freeze frames!
  if (rawInput.jumpPressed) state.runner.jumpBufferTimer = JUMP_BUFFER_TIME;
  if (rawInput.dashPressed) state.runner.dashBufferTimer = DASH_BUFFER_TIME;
  if (rawInput.slashPressed) state.runner.slashBufferTimer = 0.14;

  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - rawDt);
    state.camera.shake = Math.max(0, state.camera.shake - rawDt * 2.0);
    updateParticles(state, rawDt * 0.45);
    updateAfterimages(state, rawDt * 0.45);
    updateBirds(state, rawDt * 0.45);
    return;
  }

  let dt = rawDt;
  if (state.slowMoTimer && state.slowMoTimer > 0) {
    state.slowMoTimer = Math.max(0, state.slowMoTimer - rawDt);
    dt = rawDt * 0.38;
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
  if (state.ringChainTimer > 0) {
    state.ringChainTimer = Math.max(0, state.ringChainTimer - dt);
    if (state.ringChainTimer === 0) state.ringChain = 0;
  }
  if (state.trickComboTimer > 0) {
    state.trickComboTimer = Math.max(0, state.trickComboTimer - dt);
    if (state.trickComboTimer === 0) state.trickCombo = 0;
  }
  if (state.comboTimer > 0) {
    state.comboTimer = Math.max(0, state.comboTimer - dt);
    if (state.comboTimer === 0) {
      bankCombo(state);
    }
  }

  if (state.overdrive) {
    state.overdriveTimer -= dt;
    state.flow = Math.max(state.flow, 0.88);
    if (Math.random() < dt * 34) {
      spawnParticle(
        state,
        r.x - 0.3,
        r.y + 0.4 + Math.random() * 1.2,
        -r.vx * 0.38 - Math.random() * 5,
        (Math.random() - 0.5) * 2.0,
        0.17,
        0.44,
        palette.accentGlow,
        'ember'
      );
    }
    if (state.overdriveTimer <= 0) {
      state.overdrive = false;
      state.flow = 0.62;
    }
  }

  if (state.mode === 'endless' && !state.isTitleDemo) {
    state.skyCycle = (state.skyCycle + dt / 150) % 1;
  }

  if (state.mode === 'endless') {
    while (state.endlessCursorX < r.x + 145) {
      appendEndlessChunk(state, state.isTitleDemo);
    }
  }

  // Living sky particles: wind speed filaments, petals, embers, shooting stars
  if (Math.random() < dt * (4.0 + state.flow * 6.5 + (state.overdrive ? 8.0 : 0))) {
    spawnParticle(
      state,
      state.camera.x + state.camera.viewHeight * 0.95,
      state.camera.y + (Math.random() - 0.35) * state.camera.viewHeight * 0.72,
      -(13 + Math.random() * 10 + state.flow * 9),
      (Math.random() - 0.5) * 0.8,
      1.1 + Math.random() * 1.8,
      1.4,
      state.overdrive ? palette.accentGlow : palette.skyHorizon,
      'wind'
    );
  }
  if (Math.random() < dt * 6.0) {
    const pKind = state.worldId === 'sanctum' ? 'petal' : 'ember';
    spawnParticle(
      state,
      state.camera.x + state.camera.viewHeight * (0.4 + Math.random() * 0.6),
      state.camera.y + (Math.random() - 0.2) * state.camera.viewHeight * 0.6,
      -(2.8 + Math.random() * 3.8),
      state.worldId === 'sanctum' ? -(0.8 + Math.random() * 1.2) : 0.6 + Math.random() * 1.4,
      0.14 + Math.random() * 0.08,
      2.6,
      state.worldId === 'sanctum' ? '#FFF8F0' : palette.accentGlow,
      pKind
    );
  }
  updateShootingStars(state, dt, palette.starAlpha);
  updateWhispers(state, dt);
  updateAfterimages(state, dt);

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
    r.runPhase += (r.x - prevX) * 1.25;
    r.squashX += (1 - r.squashX) * Math.min(1, dt * 14);
    r.squashY += (1 - r.squashY) * Math.min(1, dt * 14);
    updateScarf(state.scarf, r, state.flow, state.time, dt);
    updateCamera(state.camera, r, state.flow, ground.solid ? ground.y : r.y, dt);
    updateParticles(state, dt);
    updateBirds(state, dt);
    return;
  }

  // --- Timers & Input Buffers ---
  r.dashCooldown = Math.max(0, r.dashCooldown - dt * (state.overdrive ? 1.9 : 1.0));
  r.slashTimer = Math.max(0, r.slashTimer - dt);
  r.slashCooldown = Math.max(0, r.slashCooldown - dt);
  if (r.slashTimer === 0 && !r.dashing) {
    r.attackKind = 'none';
  }
  r.invulnTimer = Math.max(0, r.invulnTimer - dt);
  r.wallKickTimer = Math.max(0, r.wallKickTimer - dt);
  r.zenRescueTimer = Math.max(0, r.zenRescueTimer - dt);

  // Emit silky Hero Afterimage Ghosts during Dash, Overdrive, Somersault, or Lotus Launch!
  const emitAfterimages = r.dashing || state.overdrive || r.spinAngle > 0.1 || r.vx > state.baseSpeed + 7.0;
  if (emitAfterimages) {
    r.afterimageTimer -= dt;
    if (r.afterimageTimer <= 0) {
      spawnAfterimage(state);
      r.afterimageTimer = r.dashing ? 0.028 : 0.055;
    }
  }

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

  if (input.slashPressed) {
    r.slashBufferTimer = 0.12;
  } else {
    r.slashBufferTimer = Math.max(0, r.slashBufferTimer - dt);
  }

  if (r.grounded || r.grinding) {
    r.coyoteTimer = COYOTE_TIME;
    r.jumpsUsed = 0;
  } else {
    r.coyoteTimer = Math.max(0, r.coyoteTimer - dt);
  }

  // --- Update Dynamic Structures (Crumble Bridges, Banner Ripples & Rolling Boulders) ---
  for (let i = 0; i < state.structures.length; i++) {
    const s = state.structures[i];
    if (s.shattered) continue;
    if (s.kind === 'bridge') {
      if (s.triggered && !s.collapsed) {
        s.collapseTimer = (s.collapseTimer ?? 0) + dt;
        if (s.collapseTimer >= BRIDGE_GRACE_TIME) {
          s.collapsed = true;
        }
      }
      if (s.collapsed) {
        s.fallOffset = (s.fallOffset ?? 0) + 18.0 * dt;
      }
    } else if (s.kind === 'banner' && (s.ripple ?? 0) > 0) {
      s.ripple = Math.max(0, (s.ripple ?? 0) - dt * 0.9);
    } else if (s.kind === 'boulder') {
      // Activate rolling boulder once within sightline (~32m ahead)
      if (s.x < r.x + 32 && s.x > r.x - 16) {
        const bvx = s.vx ?? -5.5;
        s.x += bvx * dt;
        const bt = sampleTerrain(state.spans, s.x + s.width * 0.5);
        if (bt.solid) {
          s.y = bt.y;
        } else {
          s.y -= 18 * dt;
        }
        s.rot = (s.rot ?? 0) - (bvx / Math.max(0.4, s.width * 0.5)) * dt;
      }
    }
  }

  // --- Direct Facing Direction Update from Player Input ---
  const moveX = input.moveX ?? 0;
  if (moveX > 0.1) r.facing = 1;
  else if (moveX < -0.1) r.facing = -1;
  const facing = r.facing || 1;

  // --- Standalone Snappy Sunblade Slash & Parry (3-Hit Combo, bidirectional!) ---
  if (r.slashBufferTimer > 0 && r.slashCooldown <= 0 && !r.dashing) {
    r.slashBufferTimer = 0;
    r.slashTimer = 0.24;
    r.slashCooldown = 0.17;
    r.slashCombo = (r.slashCombo % 3) + 1;
    r.swingId = (r.swingId ?? 0) + 1;
    r.attackKind = 'slash';
    r.sliding = false;
    // Controlled Dead Cells / Hollow Knight combat step (never rockets hero into enemy contact hitbox!)
    const stepSpeed = Math.abs(moveX) > 0.1 ? Math.min(Math.abs(r.vx) * 0.72 + 2.2, 8.2) : 2.6;
    r.vx = facing * stepSpeed;
    if (!r.grounded) {
      r.vy = Math.max(r.vy, 4.4);
    }
    r.squashX = 1.22;
    r.squashY = 0.86;
    const baseArcAngle = r.slashCombo === 1 ? -0.25 : r.slashCombo === 2 ? 0.24 : -0.05;
    const arcAngle = facing > 0 ? baseArcAngle : Math.PI - baseArcAngle;
    const arcRad = r.slashCombo === 3 ? 2.85 : 2.40;
    state.events.push({ type: 'slash' });
    spawnSlashArc(state, r.x + facing * 1.45, r.y + 1.08, arcAngle, arcRad, 'slash', palette.accentGlow);
    for (let i = 0; i < 8; i++) {
      spawnParticle(
        state,
        r.x + facing * 0.9,
        r.y + 0.98 + (Math.random() - 0.5) * 0.6,
        facing * (3.5 + Math.random() * 6.5),
        (Math.random() - 0.5) * 3.8,
        0.15 + Math.random() * 0.10,
        0.30,
        palette.accentGlow,
        'spark'
      );
    }
  }

  // --- Bidirectional Shadow Dash-Strike (can cancel slash recovery + full dodge i-frames!) ---
  if (r.dashBufferTimer > 0 && r.dashCooldown <= 0 && !r.dashing) {
    r.dashing = true;
    r.dashTimer = DASH_DURATION;
    r.dashCooldown = DASH_COOLDOWN;
    r.invulnTimer = Math.max(r.invulnTimer, DASH_DURATION + 0.08);
    r.slashTimer = 0.24;
    r.swingId = (r.swingId ?? 0) + 1;
    r.attackKind = 'slash';
    r.dashBufferTimer = 0;
    r.diving = false;
    r.gliding = false;
    r.grinding = false;
    r.grindStructureId = null;
    r.vy = Math.max(0, r.vy * 0.15);
    r.vx = facing * Math.max(24.5, Math.abs(r.vx) + DASH_SPEED_BONUS * 0.65);
    r.squashX = 1.32;
    r.squashY = 0.74;
    state.camera.warp = Math.max(state.camera.warp, 0.52);
    state.events.push({ type: 'dash' });
    state.events.push({ type: 'slash' });
    spawnSlashArc(
      state,
      r.x + facing * 1.3,
      r.y + 1.05,
      facing > 0 ? -0.18 : Math.PI + 0.18,
      2.3,
      'slash',
      palette.accentGlow
    );
    spawnAfterimage(state);
    spawnParticle(state, r.x, r.y + 0.85, 0, 0, 0.35, 0.32, palette.accentGlow, 'ring');
    for (let i = 0; i < 12; i++) {
      spawnParticle(
        state,
        r.x - facing * 0.2,
        r.y + 0.8 + (Math.random() - 0.5) * 0.7,
        -facing * (5 + Math.random() * 7),
        (Math.random() - 0.5) * 2.4,
        0.17 + Math.random() * 0.12,
        0.38,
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
      r.squashX = 0.8;
      r.squashY = 1.26;
      state.events.push({ type: 'jump', second: isSecond });

      const burstCount = isSecond ? 9 : 6;
      for (let i = 0; i < burstCount; i++) {
        spawnParticle(
          state,
          r.x + (Math.random() - 0.5) * 0.5,
          r.y + 0.08,
          (Math.random() - 0.5) * 3.4 - r.vx * 0.12,
          0.6 + Math.random() * 2.4,
          isSecond ? 0.16 : 0.18,
          0.38,
          isSecond ? palette.accentGlow : palette.terrainCrest,
          isSecond ? 'spark' : 'dust'
        );
      }
    }
  }

  if (!input.jumpHeld && r.vy > 6.5 && !r.dashing && r.wallKickTimer <= 0 && !r.inUpdraft) {
    r.vy -= 56.0 * dt;
  }

  // --- Slide / Crouch, Momentum Dive, Cloak Glide & Multi-Flip Sky Somersaults ---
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
      const canGlide =
        input.jumpHeld && (r.vy < -0.6 || r.inUpdraft) && (r.jumpsUsed >= 1 || r.inUpdraft);
      r.gliding = canGlide;
      if (r.gliding) {
        r.vy = Math.max(r.vy, GLIDE_MAX_FALL);
        addFlow(state, dt * 0.065);
        if (Math.random() < dt * 26) {
          spawnParticle(
            state,
            r.x - facing * 0.35,
            r.y + 1.05,
            -r.vx * 0.24,
            (Math.random() - 0.5) * 0.6,
            0.13,
            0.38,
            palette.accentGlow,
            'spark'
          );
        }
      }
    }

    if (r.spinArmed && input.jumpHeld) {
      r.spinAngle += dt * 12.6;
      if (r.spinAngle >= Math.PI * 2) {
        r.spinAngle -= Math.PI * 2;
        r.spinCount++;
        r.spinCompleted = true;
        spawnParticle(state, r.x, r.y + 0.9, 0, 0, 0.42, 0.36, palette.accentGlow, 'ring');
      }
    } else if (r.spinAngle > 0 && !input.jumpHeld) {
      r.spinAngle = Math.max(0, r.spinAngle - dt * 14);
    }
  }

  // --- Full-Control Direct Horizontal Movement (Dead Cells / Hollow Knight precision feel) ---
  const flowBonus = state.flow * 2.0 + (state.overdrive ? 2.2 : 0);
  const runMaxSpeed = (state.isTitleDemo ? 13.8 : 11.2) + flowBonus;
  const targetCruise = runMaxSpeed;

  if (r.dashing) {
    r.dashTimer -= dt;
    r.vy = 0;
    if (r.dashTimer <= 0) {
      r.dashing = false;
      r.vx = Math.sign(r.vx) * Math.min(Math.abs(r.vx), runMaxSpeed + 1.8);
    }
  } else {
    const desiredVx =
      r.sliding && Math.abs(moveX) > 0.1
        ? facing * Math.max(runMaxSpeed * 0.88, Math.abs(r.vx))
        : r.sliding && Math.abs(r.vx) > 2.0
          ? Math.sign(r.vx) * Math.max(0, Math.abs(r.vx) - 20.0 * dt)
          : moveX * runMaxSpeed;

    const reversing = r.grounded && moveX !== 0 && moveX * r.vx < -1.5;
    if (reversing && Math.random() < dt * 32) {
      spawnParticle(
        state,
        r.x + facing * 0.25,
        r.y + 0.08,
        -facing * (2.5 + Math.random() * 2.5),
        0.8 + Math.random() * 1.4,
        0.16,
        0.34,
        palette.terrainCrest,
        'dust'
      );
    }

    const rate = r.grounded
      ? reversing
        ? 155.0
        : Math.abs(moveX) > 0.1
          ? 88.0
          : r.sliding
            ? 16.0
            : 96.0
      : Math.abs(moveX) > 0.1
        ? 68.0
        : 22.0;

    const delta = desiredVx - r.vx;
    const maxStep = rate * dt;
    if (Math.abs(delta) <= maxStep) {
      r.vx = desiredVx;
    } else {
      r.vx += Math.sign(delta) * maxStep;
    }

    // Subtle downhill slide momentum bonus when actively sliding on slopes
    if (r.grounded && r.sliding && r.groundSlope * facing < -0.05) {
      r.vx += facing * Math.abs(r.groundSlope) * 18.0 * dt;
      addFlow(state, dt * 0.14);
    }

    const hardCap = runMaxSpeed + 12.0;
    r.vx = Math.max(-hardCap, Math.min(hardCap, r.vx));
  }

  if (!state.isTitleDemo && !state.overdrive) {
    state.flow = Math.max(0.08, state.flow - dt * 0.02);
  }

  // --- Ascending Wind Draft Lift ---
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
      const liftAccel = r.gliding ? 78.0 : 58.0;
      const maxLiftVy = r.gliding ? 15.5 : 11.8;
      r.vy = Math.min(maxLiftVy, r.vy + liftAccel * dt);
      addFlow(state, dt * 0.18);
      if (!s.triggered) {
        s.triggered = true;
        state.events.push({ type: 'updraft' });
        spawnBirdFlock(state, s.x + s.width * 0.5, r.y + 1.5, 5);
        registerTrick(state, 'SKY DRAFT', 0.12, 120);
      }
      if (Math.random() < dt * 28) {
        spawnParticle(
          state,
          s.x + Math.random() * s.width,
          r.y - 0.3 + Math.random() * 1.2,
          (Math.random() - 0.5) * 1.4,
          8.5 + Math.random() * 5.0,
          0.14,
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
  if (!state.isTitleDemo && r.x < 1.2) {
    r.x = 1.2;
    r.vx = Math.max(0, r.vx);
  }

  if (r.grinding && r.grindStructureId !== null) {
    const rail = state.structures.find((s) => s.id === r.grindStructureId);
    if (
      rail &&
      rail.kind === 'ribbon' &&
      r.x >= rail.x - 0.15 &&
      r.x <= rail.x + rail.width + 0.15
    ) {
      const endY = rail.endY ?? rail.y;
      const sample = sampleRibbonY(rail.x, rail.y, rail.width, endY, r.x);
      r.y = sample.y;
      r.vy = 0;
      r.groundSlope = sample.slope;
      // Keep crisp glide speed along the glowing rail in travel direction
      if (Math.abs(r.vx) < 11.5) {
        r.vx = facing * 13.5;
      }
      addFlow(state, dt * 0.26);
      state.comboPoints += Math.round(dt * 120);
      if (Math.random() < 0.65) {
        spawnParticle(
          state,
          r.x - facing * 0.15,
          r.y + 0.06,
          -r.vx * 0.28,
          1.4 + Math.random() * 2.0,
          0.13,
          0.3,
          palette.accentGlow,
          'spark'
        );
      }
    } else {
      r.grinding = false;
      r.grindStructureId = null;
      r.vy = 7.6;
      r.dashCooldown = 0;
      r.spinArmed = true;
    }
  } else if (!r.dashing) {
    if (!r.inUpdraft) {
      const baseG = Math.abs(r.vy) < 3.2 && input.jumpHeld && !r.diving ? APEX_GRAVITY : GRAVITY;
      const g = r.vy < 0 && !r.gliding ? baseG * 1.32 : baseG;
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
      terrain.y - r.y <= 0.85 &&
      (r.x - terrain.span!.startX < 2.2 || terrain.span!.endX - r.x < 2.2);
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
        registerTrick(state, 'RIBBON GLIDE', 0.14, 180);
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
      // Record safe checkpoint whenever standing cleanly on solid terrain away from chasm edge
      if (
        terrain.solid &&
        terrain.span &&
        Math.abs(landedY - terrain.y) < 0.25 &&
        r.x > terrain.span.startX + 1.1 &&
        r.x < terrain.span.endX - 1.1
      ) {
        r.safeX = r.x;
        r.safeY = terrain.y;
      }

      if (landedBridge && !landedBridge.triggered) {
        landedBridge.triggered = true;
        landedBridge.collapseTimer = 0;
        state.events.push({ type: 'bridgeCrumble' });
        for (let k = 0; k < 8; k++) {
          spawnParticle(
            state,
            landedBridge.x + Math.random() * landedBridge.width,
            landedBridge.y,
            (Math.random() - 0.5) * 2.2,
            -1.2 - Math.random() * 2.4,
            0.16,
            0.48,
            palette.archFace,
            'dust'
          );
        }
      }

      if (wasAirborne) {
        if (r.spinCompleted) {
          const flips = Math.max(1, r.spinCount);
          state.somersaultsLanded += flips;
          if (Math.abs(moveX) > 0.1 || Math.abs(r.vx) > 2.0) {
            const dir = Math.abs(moveX) > 0.1 ? Math.sign(moveX) : Math.sign(r.vx) || facing;
            r.vx = dir * Math.min(Math.abs(r.vx) + 4.8 + flips * 1.4, targetCruise + 9.5);
          }
          state.lightPulse = Math.max(state.lightPulse, 0.52);
          state.camera.warp = Math.max(state.camera.warp, 0.62);
          state.events.push({ type: 'somersault', flips });
          const flipName =
            flips >= 3 ? 'TRIPLE FLIP' : flips === 2 ? 'DOUBLE FLIP' : 'SKY FLIP';
          registerTrick(state, flipName, 0.24 + flips * 0.06, 250 * flips);
          spawnParticle(state, r.x, r.y + 0.15, 0, 0, 0.52, 0.44, palette.accentGlow, 'ring');
        }
        r.spinAngle = 0;
        r.spinCount = 0;
        r.spinArmed = false;
        r.spinCompleted = false;

        if (impactSpeed > 3.0) {
          if (r.diving) {
            if (Math.abs(moveX) > 0.1) {
              const dir = Math.sign(moveX);
              r.vx = dir * Math.min(Math.abs(r.vx) + 6.5, targetCruise + 9.5);
            }
            r.sliding = input.diveHeld;
            r.attackKind = 'slam';
            state.camera.shake = Math.max(state.camera.shake, 0.28);
            state.camera.warp = Math.max(state.camera.warp, 0.48);
            state.events.push({ type: 'slam' });
            spawnSlashArc(state, r.x, r.y + 0.35, 0, 2.5, 'slam', palette.accentGlow);
            shatterNearbyGroundEnemies(state, r.x, 3.0, palette, {
              spawnParticle,
              registerTrick,
              onDamage: (st) => handleHazardOrFall(st, false),
            });
            registerTrick(state, 'DIVE SURGE', 0.20, 200);
            spawnParticle(state, r.x, r.y + 0.1, 0, 0, 0.45, 0.36, palette.accentGlow, 'ring');
          }
          r.diving = false;
          r.squashX = Math.min(1.34, 1.08 + impactSpeed * 0.01);
          r.squashY = Math.max(0.7, 0.92 - impactSpeed * 0.008);
          state.events.push({ type: 'land', impact: Math.min(1, impactSpeed / 22) });

          for (let i = 0; i < 8; i++) {
            spawnParticle(
              state,
              r.x + (Math.random() - 0.5) * 0.7,
              r.y + 0.05,
              (Math.random() - 0.5) * 4.5,
              0.5 + Math.random() * 1.8,
              0.17,
              0.36,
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

  // --- Structure Interactions ---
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

    if (s.kind === 'banner') {
      if (!s.triggered && Math.abs(r.x - s.x) < 1.4 && r.y <= s.y + s.height + 1.2) {
        s.triggered = true;
        s.ripple = 1.0;
        addFlow(state, 0.045);
        state.score += 50;
        state.events.push({ type: 'banner' });
        for (let k = 0; k < 6; k++) {
          spawnParticle(
            state,
            s.x,
            s.y + s.height * 0.72,
            r.vx * 0.28 + Math.random() * 2.5,
            1.0 + Math.random() * 2.4,
            0.14,
            0.55,
            palette.accentGlow,
            'ember'
          );
        }
      }
      continue;
    }

    if (s.kind === 'bounce') {
      if (
        !s.triggered &&
        heroRight >= s.x - 0.3 &&
        heroLeft <= s.x + s.width + 0.3 &&
        heroBottom <= s.y + s.height + 0.55 &&
        heroTop >= s.y - 0.2
      ) {
        s.triggered = true;
        const fromDive = r.diving;
        r.vy = fromDive ? 23.6 : 21.2;
        if (Math.abs(moveX) > 0.1 || Math.abs(r.vx) > 2.0) {
          const dir = Math.abs(moveX) > 0.1 ? Math.sign(moveX) : Math.sign(r.vx) || facing;
          r.vx = dir * Math.max(Math.abs(r.vx) + 3.6, targetCruise + 2.4);
        }
        r.grounded = false;
        r.diving = false;
        r.gliding = false;
        r.jumpsUsed = 1;
        r.dashCooldown = 0;
        r.wallKickTimer = 0.28;
        r.spinArmed = true;
        r.squashX = 0.72;
        r.squashY = 1.36;
        state.camera.warp = Math.max(state.camera.warp, 0.85);
        state.camera.shake = Math.max(state.camera.shake, 0.22);
        state.lightPulse = 0.48;
        state.events.push({ type: 'bounce' });
        registerTrick(state, fromDive ? 'SUPER LOTUS VAULT' : 'LOTUS VAULT', 0.22, 220);
        spawnBirdFlock(state, s.x + 2, s.y + 3.5, 6);
        spawnParticle(state, s.x + s.width * 0.5, s.y + 0.4, 0, 0, 0.7, 0.48, palette.accentGlow, 'ring');
        for (let k = 0; k < 14; k++) {
          const ang = (k / 14) * Math.PI * 2;
          spawnParticle(
            state,
            s.x + s.width * 0.5,
            s.y + 0.4,
            Math.cos(ang) * 5.2,
            Math.abs(Math.sin(ang)) * 6.5 + 2.2,
            0.16,
            0.52,
            palette.accentGlow,
            'spark'
          );
        }
      }
      continue;
    }

    if (s.kind === 'ring' && !s.triggered) {
      const cx = s.x + s.width * 0.5;
      const cy = s.y + s.height * 0.5;
      const dx = r.x - cx;
      const dy = r.y + heroH * 0.5 - cy;
      if (dx * dx + dy * dy <= 2.35 * 2.35) {
        s.triggered = true;
        state.ringChain++;
        state.ringChainTimer = 2.8;
        const boostDir = Math.abs(moveX) > 0.1 ? Math.sign(moveX) : Math.sign(r.vx) || facing;
        r.vx = boostDir * Math.max(Math.abs(r.vx) + 4.2, targetCruise + 5.2);
        r.vy = Math.max(r.vy, 6.8);
        r.dashCooldown = 0;
        r.jumpsUsed = Math.min(r.jumpsUsed, 1);
        r.spinArmed = true;
        state.camera.warp = Math.max(state.camera.warp, 0.75);
        state.lightPulse = 0.46;
        state.events.push({ type: 'ring', chain: state.ringChain });
        registerTrick(
          state,
          state.ringChain >= 2 ? `HARMONIC RING ×${state.ringChain}` : 'HARMONIC RING',
          0.18,
          180 * state.ringChain
        );
        spawnParticle(state, cx, cy, 0, 0, 0.75, 0.46, palette.accentGlow, 'ring');
        for (let k = 0; k < 12; k++) {
          const ang = (k / 12) * Math.PI * 2;
          spawnParticle(
            state,
            cx,
            cy,
            Math.cos(ang) * 5.6 + r.vx * 0.2,
            Math.sin(ang) * 5.6,
            0.15,
            0.44,
            palette.accentGlow,
            'spark'
          );
        }
      }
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
        const boostDir = Math.abs(moveX) > 0.1 ? Math.sign(moveX) : Math.sign(r.vx) || facing;
        r.vx = boostDir * Math.max(Math.abs(r.vx) + 4.8, targetCruise + 5.2);
        if (!r.grounded) {
          r.vy = Math.max(r.vy, 6.5);
        }
        state.camera.warp = Math.max(state.camera.warp, 0.72);
        state.lightPulse = 0.68;
        state.events.push({ type: 'gate', flow: state.flow });
        registerTrick(state, 'LIGHT GATE', 0.24, 240);
        spawnBirdFlock(state, s.x + 2.5, s.y + s.height, 6);
        spawnParticle(state, s.x + s.width * 0.5, s.y + s.height * 0.5, 0, 0, 0.7, 0.48, palette.accentGlow, 'ring');
        for (let k = 0; k < 14; k++) {
          const ang = (k / 14) * Math.PI * 2;
          spawnParticle(
            state,
            s.x + s.width * 0.5,
            s.y + s.height * 0.5,
            Math.cos(ang) * 6.0 + r.vx * 0.25,
            Math.sin(ang) * 6.0,
            0.16,
            0.46,
            palette.accentGlow,
            'spark'
          );
        }
      }
      continue;
    }

    if (s.kind === 'barrier') {
      const slashLeft = r.slashTimer > 0 && facing < 0 ? 1.85 : 0;
      const slashRight = r.slashTimer > 0 && facing > 0 ? 1.85 : 0;
      if (
        heroRight + slashRight >= s.x + 0.1 &&
        heroLeft - slashLeft <= s.x + s.width - 0.1 &&
        heroTop >= s.y + 0.1 &&
        heroBottom <= s.y + s.height - 0.15
      ) {
        if (r.dashing || r.slashTimer > 0 || state.overdrive || r.invulnTimer > 0) {
          shatterStructure(state, s, 'CRYSTAL SHATTER', palette.accent, 22, 0.038);
        } else if (!state.isTitleDemo) {
          if (handleHazardOrFall(state, false, s)) return;
        }
      }
      continue;
    }

    if (s.kind === 'boulder' && !state.isTitleDemo) {
      const bCx = s.x + s.width * 0.5;
      const bCy = s.y + s.height * 0.5;
      const dx = r.x - bCx;
      const dy = r.y + heroH * 0.5 - bCy;
      const hitR = s.width * 0.44 + RUNNER_HALF_W + (r.slashTimer > 0 ? 1.45 : 0);
      if (dx * dx + dy * dy <= hitR * hitR) {
        if (r.dashing || r.slashTimer > 0 || state.overdrive || r.invulnTimer > 0) {
          shatterStructure(state, s, 'BOULDER SMASH', palette.archFace, 20, 0.036);
        } else {
          if (handleHazardOrFall(state, false, s)) return;
        }
      } else if (!s.grazed && !r.grounded && Math.abs(dx) < 1.1 && r.y > s.y + s.height * 0.7 && r.y < s.y + s.height + 1.8) {
        s.grazed = true;
        state.events.push({ type: 'graze' });
        registerTrick(state, 'BOULDER VAULT', 0.16, 200);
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
        r.vy = 17.6;
        const kickDir = Math.abs(moveX) > 0.1 ? Math.sign(moveX) : Math.sign(r.vx) || facing;
        r.vx = kickDir * Math.max(Math.abs(r.vx), targetCruise + 3.2);
        r.grounded = false;
        r.diving = false;
        r.gliding = false;
        r.dashing = false;
        r.jumpsUsed = 1;
        r.dashCooldown = 0;
        r.wallKickTimer = 0.22;
        r.spinArmed = true;
        r.squashX = 0.76;
        r.squashY = 1.3;
        state.camera.shake = Math.max(state.camera.shake, 0.2);
        state.camera.warp = Math.max(state.camera.warp, 0.52);
        state.events.push({ type: 'wallKick' });
        registerTrick(state, 'MONOLITH VAULT', 0.22, 220);
        for (let k = 0; k < 12; k++) {
          spawnParticle(
            state,
            s.x,
            r.y + 0.8,
            -2 - Math.random() * 4.5,
            1 + Math.random() * 5.5,
            0.16,
            0.42,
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
        heroBottom < lintelTop - 0.18
      ) {
        if (r.dashing || state.overdrive) {
          r.sliding = true;
        } else if (!state.isTitleDemo && r.invulnTimer <= 0) {
          r.sliding = true;
          if (handleHazardOrFall(state, false)) return;
        }
      }
      continue;
    }

    if (s.kind === 'hazard' && !state.isTitleDemo) {
      const padX = s.width * 0.24;
      const padY = s.height * 0.24;
      const hit =
        heroRight >= s.x + padX &&
        heroLeft <= s.x + s.width - padX &&
        heroTop >= s.y + 0.08 &&
        heroBottom <= s.y + s.height - padY;

      if (hit) {
        if (state.overdrive || r.invulnTimer > 0) {
          shatterStructure(state, s, 'SOLAR BREAK', palette.hazardGlow, 14, 0.025);
        } else {
          if (handleHazardOrFall(state, false, s)) return;
        }
      } else if (
        !s.grazed &&
        !r.grounded &&
        heroRight >= s.x &&
        heroLeft <= s.x + s.width &&
        heroBottom >= s.y + s.height - padY &&
        heroBottom <= s.y + s.height + 1.45
      ) {
        s.grazed = true;
        state.hitstopTimer = 0.016;
        state.events.push({ type: 'graze' });
        registerTrick(state, 'NEAR MISS', 0.15, 180);
        for (let k = 0; k < 7; k++) {
          spawnParticle(
            state,
            r.x,
            r.y,
            -r.vx * 0.2 + (Math.random() - 0.5) * 4,
            1.5 + Math.random() * 3.2,
            0.14,
            0.38,
            palette.accentGlow,
            'spark'
          );
        }
      }
    }
  }

  // --- Collect Light Shards ---
  const pickupRadiusSq = (state.overdrive ? 2.1 : 1.3) ** 2;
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
      state.score += 25;
      state.shardStreak = Math.min(10, state.shardStreak + 1);
      state.shardStreakTimer = 1.8;
      addFlow(state, 0.05);
      state.events.push({ type: 'shard', streak: state.shardStreak });
      for (let k = 0; k < 6; k++) {
        const ang = (k / 6) * Math.PI * 2 + state.time;
        spawnParticle(
          state,
          sh.x,
          sh.y,
          Math.cos(ang) * 3.2 + r.vx * 0.2,
          Math.sin(ang) * 3.2 + 0.8,
          0.14,
          0.4,
          palette.accentGlow,
          'spark'
        );
      }
    }
  }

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

  // --- Enemy AI, Orbs, Parry & Blade Combat ---
  if (
    updateEnemiesAndOrbs(state, dt, palette, {
      spawnParticle,
      registerTrick,
      onDamage: (st) => handleHazardOrFall(st, false),
    })
  ) {
    return;
  }

  const farthestX = 4.0 + state.distance;
  const newProgress = Math.max(0, r.x - farthestX);
  if (newProgress > 0) {
    state.distance += newProgress;
    if (!state.isTitleDemo) {
      state.score += Math.round(newProgress * 2);
    }
  }
  if (state.mode === 'stage' && state.stageLength > 0 && r.x >= state.stageLength) {
    bankCombo(state);
    state.phase = 'complete';
    state.lightPulse = 0.92;
    state.events.push({ type: 'complete' });
    spawnBirdFlock(state, r.x + 3.0, r.y + 4.0, 8);
  }

  const refFloorY = terrain.solid ? Math.min(terrain.y, r.safeY) : r.safeY;
  const fallFloor = refFloorY - 7.5;
  if (!r.grounded && (!terrain.solid || r.y < terrain.y - 4.0) && r.y < fallFloor) {
    if (state.isTitleDemo) {
      r.y = 2.0;
      r.vy = 0;
    } else {
      if (handleHazardOrFall(state, true)) return;
    }
  }

  const moveAbs = Math.abs(r.x - prevX);
  if (r.grounded && !r.sliding && Math.abs(r.vx) > 0.7) {
    r.runPhase += moveAbs * 1.85;
    if (Math.random() < dt * 18) {
      spawnParticle(
        state,
        r.x - facing * 0.18,
        r.y + 0.06,
        -r.vx * 0.16 - facing * Math.random() * 1.2,
        0.3 + Math.random() * 0.9,
        0.14 + Math.random() * 0.07,
        0.40,
        palette.terrainCrest,
        'dust'
      );
    }
  }
  const speedRatioLean = Math.min(1, Math.abs(r.vx) / 14.0);
  const targetLean = r.dashing
    ? 0.38
    : r.gliding
      ? 0.45
      : r.sliding
        ? -0.22
        : r.grounded
          ? Math.atan(r.groundSlope) * 0.55 * facing + 0.16 * speedRatioLean
          : Math.max(-0.30, Math.min(0.30, -r.vy * 0.015));
  r.leanAngle += (targetLean - r.leanAngle) * Math.min(1, dt * 12);
  r.squashX += (1 - r.squashX) * Math.min(1, dt * 12);
  r.squashY += (1 - r.squashY) * Math.min(1, dt * 12);

  updateScarf(state.scarf, r, state.overdrive ? 1.0 : state.flow, state.time, dt);
  const camGroundY = terrain.solid ? terrain.y : r.safeY;
  updateCamera(state.camera, r, state.overdrive ? 1.0 : state.flow, camGroundY, dt);
  updateParticles(state, dt);
  updateBirds(state, dt);
}

function shatterStructure(
  state: RunState,
  s: RunState['structures'][number],
  label: string,
  color: string,
  fragments: number,
  hitstop: number
): void {
  s.shattered = true;
  s.shatterTime = 0;
  state.hitstopTimer = hitstop;
  state.camera.shake = Math.max(state.camera.shake, 0.34);
  state.camera.warp = Math.max(state.camera.warp, 0.62);
  state.events.push({ type: 'shatter' });
  registerTrick(state, label, 0.22, 260);
  spawnParticle(state, s.x + s.width * 0.5, s.y + s.height * 0.5, 0, 0, 0.65, 0.44, color, 'ring');
  for (let k = 0; k < fragments; k++) {
    spawnParticle(
      state,
      s.x + s.width * 0.5,
      s.y + Math.random() * s.height,
      state.runner.vx * 0.55 + (state.runner.facing || 1) * (3 + Math.random() * 9),
      (Math.random() - 0.25) * 10,
      0.24 + Math.random() * 0.16,
      0.62,
      color,
      'shard'
    );
  }
}

function handleHazardOrFall(
  state: RunState,
  fromChasm = false,
  obstacle?: RunState['structures'][number]
): boolean {
  const r = state.runner;
  const palette = WORLD_PALETTES[state.worldId];

  // Forgiving Ledge Rescue on chasm fall while player still holds >1 shield pip!
  if (fromChasm && !state.zenMode && r.shieldPips > 1) {
    r.shieldPips = Math.max(0, r.shieldPips - 1);
    r.hasShield = r.shieldPips > 0;
    r.x = r.safeX;
    r.y = r.safeY + 0.65;
    r.vx = 0;
    r.vy = 2.0;
    r.grounded = false;
    r.diving = false;
    r.dashing = false;
    r.sliding = false;
    r.grinding = false;
    r.grindStructureId = null;
    r.invulnTimer = 1.45;
    r.dashCooldown = 0;
    resetScarf(state.scarf, r.x, r.y + 1.32, r.facing);
    state.camera.shake = 0.35;
    state.lightPulse = 0.52;
    state.events.push({ type: 'shieldBreak' });
    spawnWhisper(state, 'LEDGE RESCUE', r.x, r.y + 2.4);
    spawnParticle(state, r.x, r.y + 0.9, 0, 0, 0.85, 0.48, palette.accentGlow, 'ring');
    return false;
  }

  // 3-Pip Armor Shield absorbs 2 non-chasm hits (3 -> 2 -> 1 -> 0 = fallen)
  if (!fromChasm && !state.zenMode && r.shieldPips > 0) {
    r.shieldPips = Math.max(0, r.shieldPips - 1);
    r.hasShield = r.shieldPips > 0;
    if (obstacle) {
      obstacle.shattered = true;
      obstacle.shatterTime = 0;
    }
    if (r.shieldPips > 0) {
      r.invulnTimer = 1.05;
      r.vy = Math.max(r.vy, 8.2);
      state.hitstopTimer = 0.045;
      state.camera.shake = 0.42;
      state.lightPulse = 0.55;
      state.events.push({ type: 'shieldBreak' });
      spawnWhisper(state, 'SHIELD CRACKED', r.x, r.y + 2.4);
      spawnParticle(state, r.x, r.y + 0.9, 0, 0, 0.85, 0.48, palette.accentGlow, 'ring');
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        spawnParticle(
          state,
          r.x,
          r.y + 0.9,
          Math.cos(a) * 6.5,
          Math.sin(a) * 6.5,
          0.18,
          0.52,
          palette.accentGlow,
          'shard'
        );
      }
      return false;
    }
  }

  if (state.zenMode) {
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
    r.vy = 7.4;
    r.grounded = false;
    r.diving = false;
    r.gliding = true;
    r.invulnTimer = 1.65;
    r.zenRescueTimer = 0.85;
    r.dashCooldown = 0;
    resetScarf(state.scarf, r.x, r.y + 1.32, r.facing);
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

  bankCombo(state);
  state.phase = 'fallen';
  state.camera.shake = 0.48;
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
    } else if (p.kind === 'petal') {
      p.y += Math.sin(state.time * 4 + i) * 0.4 * dt;
    }
  }
}

function updateAfterimages(state: RunState, dt: number): void {
  for (let i = 0; i < state.afterimages.length; i++) {
    const g = state.afterimages[i];
    if (!g.active) continue;
    g.life -= dt;
    if (g.life <= 0) g.active = false;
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
    if (b.x < camX - 38 || b.x > camX + 68 || b.y > camY + 26) {
      if (i < 7) {
        b.x = camX + 24 + i * 5.0;
        b.y = camY + 2.2 + (i % 4) * 1.9;
        b.vx = 4.5 + (i % 3) * 1.1;
        b.vy = 0.1;
      } else {
        b.active = false;
      }
    }
  }
}

function updateShootingStars(state: RunState, dt: number, starAlpha: number): void {
  if (starAlpha > 0.35 && Math.random() < dt * 0.65) {
    for (let i = 0; i < state.shootingStars.length; i++) {
      const st = state.shootingStars[i];
      if (!st.active) {
        st.active = true;
        st.x = 0.25 + Math.random() * 0.65;
        st.y = 0.08 + Math.random() * 0.28;
        st.vx = -(0.35 + Math.random() * 0.22);
        st.vy = 0.16 + Math.random() * 0.12;
        st.life = 0.65;
        st.maxLife = 0.65;
        break;
      }
    }
  }
  for (let i = 0; i < state.shootingStars.length; i++) {
    const st = state.shootingStars[i];
    if (!st.active) continue;
    st.life -= dt;
    if (st.life <= 0) {
      st.active = false;
      continue;
    }
    st.x += st.vx * dt;
    st.y += st.vy * dt;
  }
}

function updateWhispers(state: RunState, dt: number): void {
  for (let i = 0; i < state.whispers.length; i++) {
    const w = state.whispers[i];
    if (!w.active) continue;
    w.life -= dt;
    w.y += 1.2 * dt;
    if (w.life <= 0) {
      w.active = false;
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
  let activeBoss: HudSnapshot['activeBoss'] = null;
  for (let i = 0; i < state.enemies.length; i++) {
    const e = state.enemies[i];
    if (e.isBoss && e.alive && Math.abs(e.x - state.runner.x) < 26) {
      const maxHp = e.maxHp ?? 180;
      const hp = e.hp ?? maxHp;
      activeBoss = {
        name: e.bossName ?? 'STAGE GUARDIAN',
        hp,
        maxHp,
        enraged: hp <= maxHp * 0.5,
      };
      break;
    }
  }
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
    score: state.score,
    kills: state.kills,
    parries: state.parries,
    peakCombo: state.peakCombo,
    comboPoints: state.comboPoints,
    comboMultiplier: state.comboMultiplier,
    shardsCollected: state.shardsCollected,
    shardGoal: state.shardGoal,
    flow: state.flow,
    peakFlow: state.peakFlow,
    overdrive: state.overdrive,
    shieldPips: state.runner.shieldPips,
    maxShieldPips: 3,
    hasShield: state.runner.hasShield,
    trickCombo: state.trickCombo,
    somersaultsLanded: state.somersaultsLanded,
    starsEarned: computeStarsEarned(state),
    dashReady: state.runner.dashCooldown <= 0.01,
    gliding: state.runner.gliding,
    activeBoss,
  };
}
