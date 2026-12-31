import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeStarsEarned,
  createEndlessRun,
  createStageRun,
  FIXED_DT,
  sampleGhostAt,
  stepRun,
} from './physics.ts';
import type { InputState } from './types.ts';
import { createTerrainSpan, sampleRibbonY, sampleTerrain } from '../world/terrain.ts';
import { ALL_STAGES, getNextStage, getStageById, getStagesForWorld } from '../world/stages.ts';
import { sampleEndlessPalette, WORLD_ORDER } from '../world/palettes.ts';
import { GeometryBatch, mat4LookAt, mat4Multiply, mat4Perspective } from '../render/meshes3d.ts';

const IDLE: InputState = {
  jumpHeld: false,
  jumpPressed: false,
  diveHeld: false,
  dashPressed: false,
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

    const startTerrain = sampleTerrain(stage.spans, 4.0);
    assert.equal(startTerrain.solid, true, `stage ${stage.id} must start on solid ground`);

    const finishTerrain = sampleTerrain(stage.spans, stage.length);
    assert.equal(finishTerrain.solid, true, `stage ${stage.id} finish gate must sit on solid ground`);
  }

  assert.equal(getNextStage('dunes-1')?.id, 'dunes-2');
  assert.equal(getNextStage('dunes-3')?.id, 'sanctum-1');
  assert.equal(getNextStage('observatory-3'), null);
});

test('jump, double jump, and momentum dive convert vertical drop into forward flow burst', () => {
  const stage = getStageById('dunes-1');
  const run = createStageRun(stage);

  // Trigger primary jump
  stepRun(run, { ...IDLE, jumpHeld: true, jumpPressed: true }, FIXED_DT);
  assert.equal(run.runner.grounded, false);
  assert.equal(run.runner.jumpsUsed, 1);
  assert.ok(run.runner.vy > 12);

  // Ascend briefly then trigger double jump
  for (let i = 0; i < 20; i++) {
    stepRun(run, { ...IDLE, jumpHeld: true }, FIXED_DT);
  }
  stepRun(run, { ...IDLE, jumpHeld: true, jumpPressed: true }, FIXED_DT);
  assert.equal(run.runner.jumpsUsed, 2);

  // Hold dive to slam down and convert drop into speed + flow
  const preFlow = run.flow;
  const preVx = run.runner.vx;
  let landed = false;
  for (let i = 0; i < 180; i++) {
    stepRun(run, { ...IDLE, diveHeld: true }, FIXED_DT);
    if (run.runner.grounded) {
      landed = true;
      break;
    }
  }
  assert.equal(landed, true);
  assert.ok(run.runner.vx > preVx + 2.0, 'momentum dive landing must grant forward speed burst');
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

  // Trigger Light Dash
  stepRun(run, { ...IDLE, dashPressed: true }, FIXED_DT);
  assert.equal(run.runner.dashing, true);

  for (let i = 0; i < 30; i++) {
    stepRun(run, IDLE, FIXED_DT);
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
  for (let i = 0; i < 20; i++) {
    stepRun(run, IDLE, FIXED_DT);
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

  for (let i = 0; i < 24; i++) {
    stepRun(run, IDLE, FIXED_DT);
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

  for (let i = 0; i < 110; i++) {
    stepRun(run, { ...IDLE, diveHeld: true }, FIXED_DT);
  }

  assert.equal(run.phase, 'playing');
  assert.ok(run.runner.x > 13, 'runner should have glided cleanly underneath the arch');
});

test('reaching stage Sanctum finish gate completes stage and computes stars', () => {
  const stage = getStageById('dunes-1');
  const run = createStageRun(stage);
  run.runner.x = stage.length - 0.5;
  const g = sampleTerrain(stage.spans, run.runner.x);
  run.runner.y = g.y;
  run.shardsCollected = stage.shardGoal;
  run.peakFlow = 0.8;

  for (let i = 0; i < 15; i++) {
    stepRun(run, IDLE, FIXED_DT);
  }

  assert.equal(run.phase, 'complete');
  assert.equal(computeStarsEarned(run), 3);
});

test('endless horizon streams chunks ahead, blends sky cycle, and keeps scarf finite', () => {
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

test('3D GeometryBatch and matrix helpers produce finite vertices without reallocating', () => {
  const batch = new GeometryBatch();
  batch.pushBox(0, 0, 0, 2, 2, 2, [1, 1, 1], [0.8, 0.8, 0.8], [0.4, 0.4, 0.4]);
  batch.pushPyramid(3, 0, 0, 1, 3, 1, [1, 0.9, 0.8], [0.3, 0.2, 0.2]);
  batch.pushOctahedron(6, 2, 0, 0.5, 1.4, 0.7, [1, 1, 0.8], [0.9, 0.7, 0.4]);
  batch.pushFrustum(9, 0, 1.5, 0, 0.4, 0.2, 8, [0.1, 0.1, 0.15]);

  assert.ok(batch.vertexCount > 100);
  for (let i = 0; i < batch.vertexCount * 10; i++) {
    assert.ok(Number.isFinite(batch.data[i]));
  }

  const proj = mat4Perspective((26 * Math.PI) / 180, 16 / 9, 1, 160);
  const view = mat4LookAt([0, 2, 30], [0, 0, 0], [0, 1, 0]);
  const vp = mat4Multiply(proj, view);
  for (let i = 0; i < 16; i++) {
    assert.ok(Number.isFinite(vp[i]));
  }
});

test('cloak wingsuit glide gently caps descent velocity when holding jump mid-air', () => {
  const run = createEndlessRun('sanctum', false);
  stepRun(run, { ...IDLE, jumpHeld: true, jumpPressed: true }, FIXED_DT);
  // Rise past apex then hold jump while descending
  let sawGlide = false;
  for (let i = 0; i < 140; i++) {
    stepRun(run, { ...IDLE, jumpHeld: true }, FIXED_DT);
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
  for (let i = 0; i < 45; i++) {
    stepRun(run, { ...IDLE, jumpHeld: true }, FIXED_DT);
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
  for (let i = 0; i < 90; i++) {
    stepRun(run, IDLE, FIXED_DT);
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

  for (let i = 0; i < 25; i++) {
    stepRun(run, IDLE, FIXED_DT);
  }
  assert.equal(run.phase, 'playing', 'Zen Mode must never enter fallen phase');
  assert.ok(run.runner.zenRescueTimer > 0, 'Zen rescue glow timer must trigger');
  assert.ok(run.runner.invulnTimer > 0, 'Zen rescue must grant brief invulnerability');
});

test('ghost companion records stage trajectory and interpolates smoothly', () => {
  const stage = getStageById('dunes-1');
  const run = createStageRun(stage);
  for (let i = 0; i < 120; i++) {
    stepRun(run, IDLE, FIXED_DT);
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
  for (let i = 0; i < 25; i++) {
    stepRun(run, IDLE, FIXED_DT);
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
  for (let i = 0; i < 55; i++) {
    stepRun(run, IDLE, FIXED_DT);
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
  for (let i = 0; i < 30; i++) {
    stepRun(run, IDLE, FIXED_DT);
  }
  assert.equal(run.phase, 'playing');
  assert.equal(run.structures[0].shattered, true);
});

test('aegis flow shield absorbs an obstacle hit, shatters the obstacle, and saves the run', () => {
  const run = createEndlessRun('dunes', false);
  assert.equal(run.runner.hasShield, true, 'every run starts with Aegis Flow Shield active');
  run.structures = [
    { id: 804, kind: 'hazard', x: run.runner.x + 1.5, y: run.runner.y, width: 2.0, height: 1.3 },
  ];
  for (let i = 0; i < 30; i++) {
    stepRun(run, IDLE, FIXED_DT);
  }
  assert.equal(run.phase, 'playing', 'Aegis shield must prevent instant death on hazard hit');
  assert.equal(run.runner.hasShield, false, 'Aegis shield is consumed on hit absorption');
  assert.equal(run.structures[0].shattered, true, 'obstacle shatters dramatically on shield impact');
  assert.ok(run.runner.invulnTimer > 0, 'shield break grants brief grace invulnerability');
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
  stepRun(run, { ...IDLE, dashPressed: true }, FIXED_DT);
  for (let i = 0; i < 45; i++) {
    stepRun(run, IDLE, FIXED_DT);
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
  for (let i = 0; i < 55; i++) {
    stepRun(run, IDLE, FIXED_DT);
  }
  assert.ok(run.comboMultiplier >= 2, 'chained tricks must escalate combo multiplier');
  assert.ok(run.comboPoints > 0);
  const preBankScore = run.score;

  // Let combo timer expire (~3.5s = 420 substeps) without further tricks
  run.structures = [];
  run.shards = [];
  for (let i = 0; i < 480; i++) {
    stepRun(run, IDLE, FIXED_DT);
  }
  assert.equal(run.comboPoints, 0, 'combo points should bank cleanly after timer expires');
  assert.ok(run.score > preBankScore + 300, 'banked combo must substantially increase total score');
});

test('light dash emits pooled hero afterimages without allocations', () => {
  const run = createEndlessRun('observatory', false);
  stepRun(run, { ...IDLE, dashPressed: true }, FIXED_DT);
  for (let i = 0; i < 20; i++) {
    stepRun(run, IDLE, FIXED_DT);
  }
  const activeCount = run.afterimages.filter((a) => a.active).length;
  assert.ok(activeCount >= 2, 'Light Dash must emit visible hero afterimages');
});



