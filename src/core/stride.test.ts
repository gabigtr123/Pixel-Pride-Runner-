import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeStarsEarned,
  createEndlessRun,
  createStageRun,
  FIXED_DT,
  getHudSnapshot,
  sampleGhostAt,
  stepRun,
} from './physics.ts';
import type { InputState } from './types.ts';
import { createTerrainSpan, sampleRibbonY, sampleTerrain } from '../world/terrain.ts';
import { ALL_STAGES, getNextStage, getStageById, getStagesForWorld } from '../world/stages.ts';
import { sampleEndlessPalette, WORLD_ORDER } from '../world/palettes.ts';
import { spawnEnergyOrb } from './enemies.ts';

const IDLE: InputState = {
  moveX: 0,
  jumpHeld: false,
  jumpPressed: false,
  diveHeld: false,
  dashPressed: false,
};

const RUN_RIGHT: InputState = {
  ...IDLE,
  moveX: 1,
};

const RUN_LEFT: InputState = {
  ...IDLE,
  moveX: -1,
};

test('C1 cosine spline terrain evaluates smooth heights, slopes, and chasms', () => {
  const s1 = createTerrainSpan(1, [
    { x: 0, y: 0 },
    { x: 10, y: -4 },
    { x: 20, y: 0 },
  ]);
  const s2 = createTerrainSpan(2, [
    { x: 30, y: 2 },
    { x: 50, y: 2 },
  ]);

  const start = sampleTerrain([s1, s2], 0);
  assert.equal(start.solid, true);
  assert.equal(start.y, 0);

  const midDown = sampleTerrain([s1, s2], 5);
  assert.equal(midDown.solid, true);
  assert.ok(Math.abs(midDown.y - -2) < 1e-6);
  assert.ok(midDown.slope < -0.5, 'downhill segment must report negative slope');

  const chasm = sampleTerrain([s1, s2], 25);
  assert.equal(chasm.solid, false);

  const nextSpan = sampleTerrain([s1, s2], 35);
  assert.equal(nextSpan.solid, true);
  assert.equal(nextSpan.y, 2);

  const ribbonMid = sampleRibbonY(10, 4, 20, 4, 20);
  assert.ok(ribbonMid.y < 4, 'ribbon rail should have graceful catenary sag at midpoint');
});

test('all 9 handcrafted stages across 3 worlds have valid geometry and solid Sanctum finish', () => {
  assert.equal(ALL_STAGES.length, 9);
  const ids = new Set<string>();

  for (const worldId of WORLD_ORDER) {
    const worldStages = getStagesForWorld(worldId);
    assert.equal(worldStages.length, 3, `world ${worldId} must have 3 stages`);
  }

  for (const stage of ALL_STAGES) {
    assert.equal(ids.has(stage.id), false, `duplicate stage id ${stage.id}`);
    ids.add(stage.id);
    assert.ok(stage.spans.length >= 2);
    assert.ok(stage.shards.length >= 10, `stage ${stage.id} needs shards`);
    assert.ok(stage.landmarks.length >= 5, `stage ${stage.id} needs scenic landmarks`);
    assert.ok(stage.enemies.length >= 4, `stage ${stage.id} needs at least 4 enemy encounters`);

    const startTerrain = sampleTerrain(stage.spans, 4.0);
    assert.equal(startTerrain.solid, true, `stage ${stage.id} must start on solid ground`);

    const finishTerrain = sampleTerrain(stage.spans, stage.length);
    assert.equal(finishTerrain.solid, true, `stage ${stage.id} finish gate must sit on solid ground`);
  }

  assert.equal(getNextStage('dunes-1')?.id, 'dunes-2');
  assert.equal(getNextStage('dunes-3')?.id, 'sanctum-1');
  assert.equal(getNextStage('observatory-3'), null);
});

test('full direct platformer control: idle stands still, D runs right, A turns & runs left, release stops cleanly', () => {
  const run = createStageRun(getStageById('dunes-1'));
  const startX = run.runner.x;

  // 1. Standing idle with no input keeps hero completely stationary!
  for (let i = 0; i < 40; i++) stepRun(run, IDLE, FIXED_DT);
  assert.equal(run.runner.vx, 0, 'releasing movement keys must keep hero stationary in idle');
  assert.ok(Math.abs(run.runner.x - startX) < 1e-4);

  // 2. Pressing Right (D) faces right and accelerates briskly
  for (let i = 0; i < 50; i++) stepRun(run, RUN_RIGHT, FIXED_DT);
  assert.equal(run.runner.facing, 1);
  assert.ok(run.runner.vx > 10.5, 'holding right must accelerate to full sprint');
  assert.ok(run.runner.x > startX + 3.0);
  const rightX = run.runner.x;

  // 3. Releasing D stops cleanly on a dime
  for (let i = 0; i < 35; i++) stepRun(run, IDLE, FIXED_DT);
  assert.equal(run.runner.vx, 0, 'releasing right must brake cleanly to 0');

  // 4. Pressing Left (A) flips facing to -1 and runs cleanly left!
  for (let i = 0; i < 45; i++) stepRun(run, RUN_LEFT, FIXED_DT);
  assert.equal(run.runner.facing, -1, 'holding left must flip warrior facing to -1');
  assert.ok(run.runner.vx < -10.0, 'holding left must run left');
  assert.ok(run.runner.x < rightX - 2.0);
});

test('jump, double jump, and momentum dive convert vertical drop into forward flow burst', () => {
  const stage = getStageById('dunes-1');
  const run = createStageRun(stage);

  stepRun(run, { ...RUN_RIGHT, jumpHeld: true, jumpPressed: true }, FIXED_DT);
  assert.equal(run.runner.grounded, false);
  assert.equal(run.runner.jumpsUsed, 1);
  assert.ok(run.runner.vy > 12);

  for (let i = 0; i < 20; i++) {
    stepRun(run, { ...RUN_RIGHT, jumpHeld: true }, FIXED_DT);
  }
  stepRun(run, { ...RUN_RIGHT, jumpHeld: true, jumpPressed: true }, FIXED_DT);
  assert.equal(run.runner.jumpsUsed, 2);

  const preFlow = run.flow;
  let landed = false;
  for (let i = 0; i < 180; i++) {
    stepRun(run, { ...RUN_RIGHT, diveHeld: true }, FIXED_DT);
    if (run.runner.grounded) {
      landed = true;
      break;
    }
  }
  assert.equal(landed, true);
  assert.ok(run.flow > preFlow + 0.08, 'momentum dive landing must boost flow');
});

test('light dash shatters crystal barriers cleanly without falling', () => {
  const run = createEndlessRun('dunes', false);
  run.structures = [
    {
      id: 500,
      kind: 'barrier',
      x: run.runner.x + 2.2,
      y: run.runner.y,
      width: 1.1,
      height: 2.4,
    },
  ];

  stepRun(run, { ...RUN_RIGHT, dashPressed: true }, FIXED_DT);
  assert.equal(run.runner.dashing, true);

  for (let i = 0; i < 30; i++) {
    stepRun(run, RUN_RIGHT, FIXED_DT);
  }

  assert.equal(run.phase, 'playing');
  assert.equal(run.structures[0].shattered, true);
  assert.ok(run.flow > 0.25);
});

test('light gate refreshes dash cooldown and elevates flow', () => {
  const run = createEndlessRun('sanctum', false);
  run.runner.dashCooldown = 0.8;
  run.structures = [
    {
      id: 501,
      kind: 'gate',
      x: run.runner.x + 1.2,
      y: run.runner.y - 0.5,
      width: 1.4,
      height: 3.4,
    },
  ];

  const preFlow = run.flow;
  for (let i = 0; i < 35; i++) {
    stepRun(run, RUN_RIGHT, FIXED_DT);
  }

  assert.equal(run.structures[0].triggered, true);
  assert.equal(run.runner.dashCooldown, 0);
  assert.ok(run.flow > preFlow + 0.12);
});

test('monolith wall-kick launches runner upward and resets dash cleanly', () => {
  const run = createEndlessRun('observatory', false);
  run.runner.dashCooldown = 0.7;
  run.structures = [
    {
      id: 502,
      kind: 'monolith',
      x: run.runner.x + 1.5,
      y: run.runner.y,
      width: 1.8,
      height: 4.8,
    },
  ];

  for (let i = 0; i < 40; i++) {
    stepRun(run, RUN_RIGHT, FIXED_DT);
  }

  assert.equal(run.phase, 'playing');
  assert.equal(run.structures[0].triggered, true);
  assert.ok(run.runner.vy > 8, 'monolith wall-kick should vault the runner upward');
  assert.equal(run.runner.dashCooldown, 0);
});

test('sliding passes safely underneath a low temple arch', () => {
  const run = createEndlessRun('dunes', false);
  run.structures = [
    {
      id: 503,
      kind: 'arch',
      x: run.runner.x + 1.5,
      y: run.runner.y,
      width: 8.5,
      height: 2.5,
      clearance: 1.2,
    },
  ];

  for (let i = 0; i < 130; i++) {
    stepRun(run, { ...RUN_RIGHT, diveHeld: true }, FIXED_DT);
  }

  assert.equal(run.phase, 'playing');
  assert.ok(run.runner.x > 13, 'runner should have slid cleanly underneath the arch');
});

test('reaching stage Sanctum finish gate completes stage and computes stars', () => {
  const stage = getStageById('dunes-1');
  const run = createStageRun(stage);
  run.runner.x = stage.length - 0.5;
  const g = sampleTerrain(stage.spans, run.runner.x);
  run.runner.y = g.y;
  run.shardsCollected = stage.shardGoal;
  run.peakFlow = 0.8;

  for (let i = 0; i < 30; i++) {
    stepRun(run, RUN_RIGHT, FIXED_DT);
  }

  assert.equal(run.phase, 'complete');
  assert.equal(computeStarsEarned(run), 3);
});

test('title demo streams chunks ahead, blends sky cycle, and keeps scarf finite', () => {
  const run = createEndlessRun('dunes', true);
  for (let i = 0; i < 360; i++) {
    stepRun(run, IDLE, FIXED_DT);
  }
  assert.ok(run.distance > 30);
  assert.ok(run.endlessCursorX > run.runner.x + 100);
  for (const node of run.scarf) {
    assert.ok(Number.isFinite(node.x) && Number.isFinite(node.y));
  }

  const p0 = sampleEndlessPalette(0.1);
  const p1 = sampleEndlessPalette(0.5);
  const p2 = sampleEndlessPalette(0.85);
  assert.ok(p0.skyTop.startsWith('#') && p1.skyTop.startsWith('#') && p2.skyTop.startsWith('#'));
});

test('expressive wavy scarf remains finite and exhibits real vertical wave variance', () => {
  const run = createEndlessRun('dunes', false);
  for (let i = 0; i < 180; i++) {
    stepRun(run, RUN_RIGHT, FIXED_DT);
  }
  let minY = Infinity;
  let maxY = -Infinity;
  for (const node of run.scarf) {
    assert.ok(Number.isFinite(node.x) && Number.isFinite(node.y), 'scarf nodes must remain finite');
    if (node.y < minY) minY = node.y;
    if (node.y > maxY) maxY = node.y;
  }
  assert.ok(maxY - minY > 0.04, `scarf must billow with vertical wave variance, got ${(maxY - minY).toFixed(4)}`);
});

test('cloak wingsuit glide gently caps descent velocity when holding jump mid-air', () => {
  const run = createEndlessRun('sanctum', false);
  stepRun(run, { ...RUN_RIGHT, jumpHeld: true, jumpPressed: true }, FIXED_DT);
  let sawGlide = false;
  for (let i = 0; i < 140; i++) {
    stepRun(run, { ...RUN_RIGHT, jumpHeld: true }, FIXED_DT);
    if (run.runner.gliding) {
      sawGlide = true;
      assert.ok(run.runner.vy >= -3.1, 'gliding descent speed must be gently capped');
    }
  }
  assert.equal(sawGlide, true, 'holding jump while descending must engage Cloak Glide');
});

test('updraft wind column lifts runner upward and refreshes air-dash', () => {
  const run = createEndlessRun('observatory', false);
  run.runner.dashCooldown = 0.8;
  run.structures = [
    {
      id: 700,
      kind: 'updraft',
      x: run.runner.x + 0.5,
      y: run.runner.y - 2,
      width: 6.0,
      height: 14.0,
    },
  ];
  const startY = run.runner.y;
  for (let i = 0; i < 60; i++) {
    stepRun(run, { ...RUN_RIGHT, jumpHeld: true }, FIXED_DT);
  }
  assert.ok(run.runner.y > startY + 2.0, 'updraft column should lift runner high into the sky');
  assert.equal(run.runner.dashCooldown, 0, 'updraft should refresh air-dash');
  assert.equal(run.structures[0].triggered, true);
});

test('crumble bridge supports runner during grace window then drops behind them', () => {
  const run = createEndlessRun('dunes', false);
  run.spans = [];
  run.runner.y = 3.0;
  run.runner.grounded = false;
  run.runner.vy = -2.0;
  run.structures = [
    {
      id: 701,
      kind: 'bridge',
      x: run.runner.x - 1.0,
      y: 2.0,
      width: 14.0,
      height: 0.72,
    },
  ];

  let supported = false;
  for (let i = 0; i < 95; i++) {
    stepRun(run, RUN_RIGHT, FIXED_DT);
    if (run.runner.grounded && Math.abs(run.runner.y - 2.72) < 0.15) {
      supported = true;
    }
  }
  assert.equal(supported, true, 'bridge must support the runner cleanly on touchdown');
  assert.equal(run.structures[0].triggered, true);
  assert.equal(run.structures[0].collapsed, true, 'bridge should crumble after grace window');
  assert.ok((run.structures[0].fallOffset ?? 0) > 1.0);
});

test('zen mode rescues runner gracefully into light instead of ending run on hazard', () => {
  const run = createEndlessRun('dunes', false, true);
  assert.equal(run.zenMode, true);
  run.runner.shieldPips = 0;
  run.runner.hasShield = false;
  run.structures = [
    {
      id: 702,
      kind: 'hazard',
      x: run.runner.x + 1.2,
      y: run.runner.y,
      width: 2.0,
      height: 1.4,
    },
  ];

  for (let i = 0; i < 40; i++) {
    stepRun(run, RUN_RIGHT, FIXED_DT);
  }
  assert.equal(run.phase, 'playing', 'Zen Mode must never enter fallen phase');
  assert.ok(run.runner.zenRescueTimer > 0, 'Zen rescue glow timer must trigger');
  assert.ok(run.runner.invulnTimer > 0, 'Zen rescue must grant brief invulnerability');
});

test('ghost companion records stage trajectory and interpolates smoothly', () => {
  const stage = getStageById('dunes-1');
  const run = createStageRun(stage);
  for (let i = 0; i < 120; i++) {
    stepRun(run, RUN_RIGHT, FIXED_DT);
  }
  assert.ok(run.ghostRecording.length >= 8, 'stage run must record periodic ghost samples');
  const mid = sampleGhostAt(run.ghostRecording, 0.5);
  assert.ok(mid !== null && Number.isFinite(mid.x) && Number.isFinite(mid.y));
  assert.ok(mid.x > 4.0);
});

test('resonance lotus bounce pad launches runner sky-high and arms multi-flip somersaults', () => {
  const run = createEndlessRun('dunes', false);
  run.structures = [
    {
      id: 800,
      kind: 'bounce',
      x: run.runner.x + 1.0,
      y: run.runner.y,
      width: 2.6,
      height: 0.55,
    },
  ];
  for (let i = 0; i < 40; i++) {
    stepRun(run, RUN_RIGHT, FIXED_DT);
  }
  assert.equal(run.structures[0].triggered, true);
  assert.ok(run.runner.y > 1.8 && run.runner.vy > 10, 'lotus bounce pad must catapult runner high');
  assert.equal(run.runner.spinArmed, true);
});

test('harmonic speed ring chain accelerates runner and increments ring chain', () => {
  const run = createEndlessRun('sanctum', false);
  run.structures = [
    { id: 801, kind: 'ring', x: run.runner.x + 1.2, y: run.runner.y - 0.5, width: 1.5, height: 2.8 },
    { id: 802, kind: 'ring', x: run.runner.x + 4.8, y: run.runner.y - 0.2, width: 1.5, height: 2.8 },
  ];
  for (let i = 0; i < 70; i++) {
    stepRun(run, RUN_RIGHT, FIXED_DT);
  }
  assert.equal(run.ringChain, 2);
  assert.ok(run.flow > 0.45);
});

test('solar overdrive smashes obsidian hazards cleanly without falling', () => {
  const run = createEndlessRun('observatory', false);
  run.overdrive = true;
  run.overdriveTimer = 5.0;
  run.flow = 0.92;
  run.structures = [
    { id: 803, kind: 'hazard', x: run.runner.x + 1.5, y: run.runner.y, width: 2.0, height: 1.3 },
  ];
  for (let i = 0; i < 40; i++) {
    stepRun(run, RUN_RIGHT, FIXED_DT);
  }
  assert.equal(run.phase, 'playing');
  assert.equal(run.structures[0].shattered, true);
});

test('3-pip armor shield absorbs two hits (3 -> 2 -> 1) and falls on third hit (0)', () => {
  const run = createEndlessRun('dunes', false);
  assert.equal(run.runner.shieldPips, 3, 'every run starts with 3 shield pips');
  assert.equal(run.runner.hasShield, true);

  // Hit 1: 3 -> 2
  run.structures = [
    { id: 804, kind: 'hazard', x: run.runner.x + 1.4, y: run.runner.y, width: 2.0, height: 1.3 },
  ];
  for (let i = 0; i < 45; i++) stepRun(run, RUN_RIGHT, FIXED_DT);
  assert.equal(run.phase, 'playing');
  assert.equal(run.runner.shieldPips, 2);
  assert.equal(run.runner.hasShield, true);
  assert.equal(run.structures[0].shattered, true);
  assert.ok(run.runner.invulnTimer > 0);

  // Hit 2: 2 -> 1
  run.runner.invulnTimer = 0;
  run.runner.y = sampleTerrain(run.spans, run.runner.x).y;
  run.runner.vy = 0;
  run.runner.grounded = true;
  run.structures = [
    { id: 814, kind: 'hazard', x: run.runner.x + 1.2, y: run.runner.y, width: 2.0, height: 1.3 },
  ];
  for (let i = 0; i < 45; i++) stepRun(run, RUN_RIGHT, FIXED_DT);
  assert.equal(run.phase, 'playing');
  assert.equal(run.runner.shieldPips, 1);
  assert.equal(run.runner.hasShield, true);
  assert.equal(run.structures[0].shattered, true);

  // Hit 3: 1 -> 0 = fallen
  run.runner.invulnTimer = 0;
  run.runner.y = sampleTerrain(run.spans, run.runner.x).y;
  run.runner.vy = 0;
  run.runner.grounded = true;
  run.structures = [
    { id: 824, kind: 'hazard', x: run.runner.x + 1.2, y: run.runner.y, width: 2.0, height: 1.3 },
  ];
  for (let i = 0; i < 45; i++) stepRun(run, RUN_RIGHT, FIXED_DT);
  assert.equal(run.runner.shieldPips, 0);
  assert.equal(run.runner.hasShield, false);
  assert.equal(run.phase, 'fallen');
});

test('rolling boulder rolls toward hero and shatters cleanly on light dash', () => {
  const run = createEndlessRun('dunes', false);
  const startBoulderX = run.runner.x + 6.0;
  run.structures = [
    {
      id: 805,
      kind: 'boulder',
      x: startBoulderX,
      y: run.runner.y,
      width: 1.85,
      height: 1.85,
      vx: -5.5,
      rot: 0,
    },
  ];
  stepRun(run, { ...RUN_RIGHT, dashPressed: true }, FIXED_DT);
  for (let i = 0; i < 45; i++) {
    stepRun(run, RUN_RIGHT, FIXED_DT);
  }
  assert.equal(run.phase, 'playing');
  assert.equal(run.structures[0].shattered, true, 'Light Dash must smash rolling canyon boulders');
  assert.ok(run.structures[0].x < startBoulderX, 'boulder must roll dynamically along terrain');
  assert.ok(run.comboPoints > 0 || run.score > 200, 'smashing boulder must award trick combo points');
});

test('combo trick chain multiplies points and banks into score when timer expires', () => {
  const run = createEndlessRun('sanctum', false);
  run.structures = [
    { id: 806, kind: 'ring', x: run.runner.x + 1.2, y: run.runner.y - 0.5, width: 1.5, height: 2.8 },
    { id: 807, kind: 'ring', x: run.runner.x + 4.8, y: run.runner.y - 0.2, width: 1.5, height: 2.8 },
  ];
  for (let i = 0; i < 70; i++) {
    stepRun(run, RUN_RIGHT, FIXED_DT);
  }
  assert.ok(run.comboMultiplier >= 2, 'chained tricks must escalate combo multiplier');
  assert.ok(run.comboPoints > 0);
  const preBankScore = run.score;

  run.structures = [];
  run.shards = [];
  for (let i = 0; i < 520; i++) {
    stepRun(run, IDLE, FIXED_DT);
  }
  assert.equal(run.comboPoints, 0, 'combo points should bank cleanly after timer expires');
  assert.ok(run.score > preBankScore + 300, 'banked combo must substantially increase total score');
});

test('light dash emits pooled hero afterimages without allocations', () => {
  const run = createEndlessRun('observatory', false);
  stepRun(run, { ...RUN_RIGHT, dashPressed: true }, FIXED_DT);
  for (let i = 0; i < 20; i++) {
    stepRun(run, RUN_RIGHT, FIXED_DT);
  }
  const activeCount = run.afterimages.filter((a) => a.active).length;
  assert.ok(activeCount >= 2, 'Light Dash must emit visible hero afterimages');
});

test('blade dash-strike slashes hovering sentinel drone and resets air-dash and double-jump', () => {
  const run = createEndlessRun('dunes', false);
  run.runner.grounded = false;
  run.runner.y = 2.0;
  run.runner.jumpsUsed = 2;
  run.enemies = [
    {
      id: 901,
      kind: 'drone',
      x: run.runner.x + 2.2,
      y: 2.3,
      baseX: run.runner.x + 2.2,
      baseY: 2.3,
      width: 1.35,
      height: 1.35,
      patrolRange: 0,
      vx: 0,
      vy: 0,
      alive: true,
      phase: 0,
      fireCooldown: 99,
      telegraphTimer: 0,
      hitAnim: 0,
    },
  ];
  stepRun(run, { ...RUN_RIGHT, dashPressed: true }, FIXED_DT);
  for (let i = 0; i < 20; i++) stepRun(run, RUN_RIGHT, FIXED_DT);
  assert.equal(run.enemies[0].alive, false, 'dash-strike must destroy sentinel drone');
  assert.equal(run.kills, 1);
  assert.equal(run.runner.dashCooldown, 0, 'aerial kill must reset dash cooldown');
  assert.ok(run.runner.jumpsUsed <= 1, 'aerial kill must restore double-jump');
});

test('orb parry reflects golem plasma orb for a deflect kill and restores a shield pip', () => {
  const run = createEndlessRun('observatory', false);
  run.runner.shieldPips = 1;
  run.runner.hasShield = true;
  run.enemies = [
    {
      id: 902,
      kind: 'golem',
      x: run.runner.x + 9.0,
      y: run.runner.y + 0.5,
      baseX: run.runner.x + 9.0,
      baseY: run.runner.y + 0.5,
      width: 2.1,
      height: 3.1,
      patrolRange: 0,
      vx: 0,
      vy: 0,
      alive: true,
      phase: 0,
      fireCooldown: 99,
      telegraphTimer: 0,
      hitAnim: 0,
    },
  ];
  spawnEnergyOrb(run, run.runner.x + 2.1, run.runner.y + 1.0, -11.5, 0, 902, '#FF4D6D');
  stepRun(run, { ...IDLE, slashPressed: true }, FIXED_DT);
  for (let i = 0; i < 80; i++) stepRun(run, IDLE, FIXED_DT);
  assert.equal(run.parries, 1, 'slashing incoming orb must trigger parry');
  assert.equal(run.enemies[0].alive, false, 'parried orb must deflect back and slay golem');
  assert.equal(run.kills, 1);
  assert.ok(run.runner.shieldPips >= 2, 'parry must restore a shield pip');
});

test('meteor dive-slam crushes ground armored scarab within shockwave radius', () => {
  const run = createEndlessRun('sanctum', false);
  const gx = run.runner.x + 1.8;
  const gy = sampleTerrain(run.spans, gx).y;
  run.runner.grounded = false;
  run.runner.y = gy + 4.0;
  run.runner.vy = -5.0;
  run.enemies = [
    {
      id: 903,
      kind: 'scarab',
      x: gx,
      y: gy,
      baseX: gx,
      baseY: gy,
      width: 1.5,
      height: 1.0,
      patrolRange: 0.2,
      vx: 0,
      vy: 0,
      alive: true,
      phase: 0,
      fireCooldown: 99,
      telegraphTimer: 0,
      hitAnim: 0,
    },
  ];
  for (let i = 0; i < 60; i++) {
    stepRun(run, { ...RUN_RIGHT, diveHeld: true }, FIXED_DT);
    if (!run.enemies[0].alive) break;
  }
  assert.equal(run.phase, 'playing');
  assert.equal(run.enemies[0].alive, false, 'meteor dive-slam must crush armored scarab');
  assert.equal(run.kills, 1);
});

test('standalone Sunblade Slash destroys drone bidirectionally (left & right) and cycles 3-hit combo', () => {
  const run = createEndlessRun('dunes', false);
  run.runner.x = 12.0;
  run.runner.dashCooldown = 0.75;
  run.enemies = [
    {
      id: 910,
      kind: 'drone',
      x: run.runner.x - 2.1, // Enemy behind to the LEFT!
      y: run.runner.y + 1.1,
      baseX: run.runner.x - 2.1,
      baseY: run.runner.y + 1.1,
      width: 1.35,
      height: 1.35,
      patrolRange: 0,
      vx: 0,
      vy: 0,
      alive: true,
      phase: 0,
      fireCooldown: 99,
      telegraphTimer: 0,
      hitAnim: 0,
    },
  ];

  // Turn left and slash!
  stepRun(run, { ...RUN_LEFT, slashPressed: true }, FIXED_DT);
  assert.equal(run.runner.facing, -1);
  assert.equal(run.runner.slashCombo, 1);
  for (let i = 0; i < 12; i++) stepRun(run, IDLE, FIXED_DT);
  assert.equal(run.enemies[0].alive, false, 'facing left and slashing must destroy drone on the left');

  for (let i = 0; i < 28; i++) stepRun(run, IDLE, FIXED_DT);
  stepRun(run, { ...IDLE, slashPressed: true }, FIXED_DT);
  assert.equal(run.runner.slashCombo, 2);

  for (let i = 0; i < 28; i++) stepRun(run, IDLE, FIXED_DT);
  stepRun(run, { ...IDLE, slashPressed: true }, FIXED_DT);
  assert.equal(run.runner.slashCombo, 3);

  for (let i = 0; i < 28; i++) stepRun(run, IDLE, FIXED_DT);
  stepRun(run, { ...IDLE, slashPressed: true }, FIXED_DT);
  assert.equal(run.runner.slashCombo, 1);
});

test('forgiving ledge rescue restores hero to last safe ledge on chasm fall when shield pips > 1', () => {
  const run = createStageRun(getStageById('dunes-1'));
  run.runner.safeX = 6.0;
  run.runner.safeY = 0;
  run.runner.shieldPips = 3;
  run.runner.grounded = false;
  run.runner.x = 30.0;
  run.runner.y = -40.0;
  run.spans = [];

  stepRun(run, IDLE, FIXED_DT);
  assert.equal(run.phase, 'playing', 'falling into chasm with >1 shield pip must trigger Ledge Rescue');
  assert.equal(run.runner.shieldPips, 2);
  assert.equal(run.runner.x, 6.0);
  assert.ok(run.runner.invulnTimer > 0.5);
  assert.ok(
    Math.abs(run.scarf[run.scarf.length - 1].x - run.runner.x) < 3.0,
    'ledge rescue must reset scarf near hero instead of stretching from chasm'
  );
});

test('hitting a low arch standing up removes only 1 shield pip (no instant 3-frame death)', () => {
  const run = createEndlessRun('dunes', false);
  const archX = run.runner.x + 1.0;
  const gy = sampleTerrain(run.spans, archX + 3.0).y;
  run.structures = [
    { id: 920, kind: 'arch', x: archX, y: gy, width: 8.0, height: 2.55, clearance: 1.2 },
  ];
  for (let i = 0; i < 40; i++) {
    stepRun(run, RUN_RIGHT, FIXED_DT);
  }
  assert.equal(run.phase, 'playing', 'single arch hit with 3 shield pips must not instant-kill');
  assert.equal(run.runner.shieldPips, 2, 'arch hit must deduct exactly 1 shield pip');
  assert.ok(run.runner.invulnTimer > 0.2);
});

test('left-facing Sunblade Slash shatters crystal barrier on the left', () => {
  const run = createEndlessRun('dunes', false);
  run.runner.x = 14.0;
  const bx = run.runner.x - 2.2;
  const gy = sampleTerrain(run.spans, bx).y;
  run.structures = [
    { id: 921, kind: 'barrier', x: bx, y: gy, width: 1.15, height: 2.4 },
  ];
  stepRun(run, { ...RUN_LEFT, slashPressed: true }, FIXED_DT);
  for (let i = 0; i < 10; i++) stepRun(run, IDLE, FIXED_DT);
  assert.equal(run.structures[0].shattered, true, 'facing left and slashing must shatter barrier on the left');
});

test('stationary dive-slam does not launch hero rightward and pacing does not farm distance', () => {
  const run = createEndlessRun('dunes', false);
  run.runner.x = 12.0;
  run.runner.y = 4.5;
  run.runner.grounded = false;
  run.runner.vx = 0;
  for (let i = 0; i < 50; i++) {
    stepRun(run, { ...IDLE, diveHeld: true }, FIXED_DT);
  }
  assert.equal(run.runner.grounded, true);
  assert.ok(Math.abs(run.runner.vx) < 0.5, 'stationary dive-slam must not hijack horizontal velocity');

  // Walk right, brake to rest, then pace left and right over already-visited ground
  for (let i = 0; i < 60; i++) stepRun(run, RUN_RIGHT, FIXED_DT);
  for (let i = 0; i < 30; i++) stepRun(run, IDLE, FIXED_DT);
  const maxDist = run.distance;
  for (let i = 0; i < 40; i++) stepRun(run, RUN_LEFT, FIXED_DT);
  for (let i = 0; i < 30; i++) stepRun(run, RUN_RIGHT, FIXED_DT);
  assert.equal(run.distance, maxDist, 'pacing back and forth over visited ground must not inflate distance');
});

test('multi-hit combat: scarab takes stagger, knockback, hit-flash, damage number on hit 1 and tumbles in slow-mo on kill', () => {
  const run = createEndlessRun('dunes', false);
  const sx = run.runner.x + 2.0;
  const sy = sampleTerrain(run.spans, sx).y;
  run.enemies = [
    {
      id: 940,
      kind: 'scarab',
      x: sx,
      y: sy,
      baseX: sx,
      baseY: sy,
      width: 1.75,
      height: 1.25,
      patrolRange: 3.0,
      vx: 0,
      vy: 0,
      alive: true,
      phase: 0,
      fireCooldown: 99,
      telegraphTimer: 0,
      hitAnim: 0,
    },
  ];

  // Hit 1: light slash deals 25/50 dmg, triggers stagger + knockback + hitFlash + floating damage number
  stepRun(run, { ...IDLE, slashPressed: true }, FIXED_DT);
  for (let i = 0; i < 10; i++) stepRun(run, IDLE, FIXED_DT);
  assert.equal(run.enemies[0].alive, true, 'scarab with 50 HP must survive 1 light slash');
  assert.equal(run.enemies[0].hp, 25);
  assert.ok((run.enemies[0].staggerTimer ?? 0) > 0, 'hit must stagger scarab');
  assert.ok((run.enemies[0].knockbackVx ?? 0) > 0, 'hit must apply directional knockback');
  assert.ok(
    (run.damageNumbers ?? []).some((d) => d.active && d.value === '25'),
    'hit must spawn floating damage number'
  );

  // Wait for slash cooldown, close distance slightly, then deliver Hit 2 for the kill
  for (let i = 0; i < 26; i++) stepRun(run, RUN_RIGHT, FIXED_DT);
  stepRun(run, { ...IDLE, slashPressed: true }, FIXED_DT);
  for (let i = 0; i < 12; i++) stepRun(run, IDLE, FIXED_DT);
  assert.equal(run.enemies[0].alive, false, 'second slash must slay scarab');
  assert.ok((run.enemies[0].deathTimer ?? 0) > 0, 'slain enemy must enter dying tumble animation');
  assert.ok((run.slowMoTimer ?? 0) > 0, 'lethal kill must trigger brief slow-mo beat');
});

test('all 9 handcrafted stages remain numerically stable across 600 ticks of active traversal and combat', () => {
  for (const stage of ALL_STAGES) {
    const run = createStageRun(stage);
    for (let tick = 0; tick < 600; tick++) {
      const inp = {
        moveX: 1,
        jumpHeld: tick % 90 < 18,
        jumpPressed: tick % 90 === 0,
        diveHeld: false,
        dashPressed: tick % 140 === 40,
        slashPressed: tick % 45 === 10,
      };
      stepRun(run, inp, FIXED_DT);
      assert.ok(Number.isFinite(run.runner.x) && Number.isFinite(run.runner.y), `${stage.id} runner NaN`);
      assert.ok(Number.isFinite(run.camera.x) && Number.isFinite(run.camera.y), `${stage.id} camera NaN`);
      for (const n of run.scarf) {
        assert.ok(Number.isFinite(n.x) && Number.isFinite(n.y), `${stage.id} scarf NaN`);
      }
      if (run.phase === 'fallen' || run.phase === 'complete') break;
    }
  }
});

test('backstab crit deals 1.5x damage when slashing an enemy from behind', () => {
  const run = createEndlessRun('dunes', false);
  const sx = run.runner.x + 2.0;
  const sy = sampleTerrain(run.spans, sx).y;
  run.enemies = [
    {
      id: 951,
      kind: 'scarab',
      x: sx,
      y: sy,
      baseX: sx,
      baseY: sy,
      width: 1.75,
      height: 1.25,
      patrolRange: 3.0,
      vx: 3.0,
      vy: 0,
      facing: 1, // Facing right — hero on left is behind the enemy!
      alive: true,
      phase: 0,
      fireCooldown: 99,
      telegraphTimer: 0.4,
      hitAnim: 0,
      maxHp: 60,
      hp: 60,
    },
  ];

  stepRun(run, { ...IDLE, slashPressed: true }, FIXED_DT);
  for (let i = 0; i < 8; i++) stepRun(run, IDLE, FIXED_DT);
  // Base light slash = 25, backstab 1.5x = Math.round(37.5) = 38 -> remaining HP = 22
  assert.equal(run.enemies[0].hp, 22, 'backstab crit must deal 1.5x damage (38 dmg)');
});

test('staggered enemy does not deal contact damage when hero overlaps it', () => {
  const run = createEndlessRun('dunes', false);
  const sx = run.runner.x;
  const sy = run.runner.y;
  run.enemies = [
    {
      id: 952,
      kind: 'scarab',
      x: sx,
      y: sy,
      baseX: sx,
      baseY: sy,
      width: 1.75,
      height: 1.25,
      patrolRange: 3.0,
      vx: 0,
      vy: 0,
      alive: true,
      phase: 0,
      fireCooldown: 99,
      telegraphTimer: 0,
      hitAnim: 0,
      staggerTimer: 0.4,
      maxHp: 50,
      hp: 25,
    },
  ];

  const pipsBefore = run.runner.shieldPips;
  for (let i = 0; i < 6; i++) stepRun(run, IDLE, FIXED_DT);
  assert.equal(run.runner.shieldPips, pipsBefore, 'staggered enemy must never deal cheap contact damage');
});

test('shadow dash grants i-frames allowing hero to dash cleanly through enemies', () => {
  const run = createEndlessRun('dunes', false);
  const sx = run.runner.x + 2.2;
  const sy = sampleTerrain(run.spans, sx).y;
  run.enemies = [
    {
      id: 953,
      kind: 'scarab',
      x: sx,
      y: sy,
      baseX: sx,
      baseY: sy,
      width: 1.75,
      height: 1.25,
      patrolRange: 0,
      vx: 0,
      vy: 0,
      alive: true,
      phase: 0,
      fireCooldown: 99,
      telegraphTimer: 0,
      hitAnim: 0,
      maxHp: 50,
      hp: 50,
    },
  ];

  const pipsBefore = run.runner.shieldPips;
  stepRun(run, { ...RUN_RIGHT, dashPressed: true }, FIXED_DT);
  for (let i = 0; i < 16; i++) stepRun(run, RUN_RIGHT, FIXED_DT);
  assert.equal(run.runner.shieldPips, pipsBefore, 'shadow dash i-frames must prevent contact damage');
  assert.ok(run.runner.invulnTimer >= 0, 'invulnTimer must remain valid');
});

test('all 9 stages feature a Stage Guardian Boss that populates activeBoss HUD and enrages at <=50% HP', () => {
  for (const stage of ALL_STAGES) {
    const boss = stage.enemies.find((e) => e.isBoss);
    assert.ok(boss, `stage ${stage.id} must have a Stage Guardian Boss`);
    assert.ok((boss.bossName ?? '').length > 2, `stage ${stage.id} boss must have a display name`);
  }

  const run = createStageRun(getStageById('dunes-1'));
  const boss = run.enemies.find((e) => e.isBoss)!;
  assert.equal(getHudSnapshot(run).activeBoss, null, 'boss HUD stays hidden when far away');

  // Move hero into Boss Arena range (< 26m)
  run.runner.x = boss.x - 10;
  run.runner.y = sampleTerrain(run.spans, run.runner.x).y;
  const hudNear = getHudSnapshot(run);
  assert.ok(hudNear.activeBoss, 'approaching Stage Guardian Boss must activate Boss HUD');
  assert.equal(hudNear.activeBoss?.name, 'SOLAR COLOSSUS');
  assert.equal(hudNear.activeBoss?.enraged, false);

  // Damage boss below 50% HP -> enraged state activates
  boss.hp = Math.floor((boss.maxHp ?? 180) * 0.45);
  const hudEnraged = getHudSnapshot(run);
  assert.equal(hudEnraged.activeBoss?.enraged, true, 'boss below 50% HP must report enraged');

  // Slay boss -> Boss HUD clears
  boss.alive = false;
  boss.hp = 0;
  assert.equal(getHudSnapshot(run).activeBoss, null, 'slaying boss must clear activeBoss HUD');
});



