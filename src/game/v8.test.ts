import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  BACKDROP_PATHS,
  CLOUDS_LAYER_PATH,
  getParallaxLayerPath,
  type BackdropId,
  type ParallaxPlane,
} from './artAssets';
import { spawnImpactRing, stepCamera, triggerCameraPunch } from './camera';
import { makeSeededRng } from './challenge';
import {
  FLOW_OVERDRIVE_DURATION,
  GROUND_Y,
  MAX_SPEED,
  VAULT_JUMP_IMPULSE,
} from './constants';
import {
  addFlow,
  applyDamageToPlayer,
  createInitialState,
  extractHudSnapshot,
  startNewRun,
  stepSimulation,
} from './engine';
import type { InputFrame } from './types';

const IDLE: InputFrame = {
  jumpHeld: false,
  jumpJustPressed: false,
  jumpJustReleased: false,
  duckHeld: false,
  duckJustPressed: false,
  dashJustPressed: false,
};

test('v8.0 Dynamic Camera: launch sweep, speed look-ahead, altitude tracking, micro-zoom punch & pooled impact rings', () => {
  const titleState = createInitialState(0, 'title', 'stride');
  assert.equal(titleState.camera.launchProgress, 0, 'Title diorama starts at launchProgress 0');

  const state = startNewRun(titleState);
  assert.equal(state.camera.launchProgress, 0, 'Launching from Title preserves launchProgress for smooth sweep');

  state.speed = MAX_SPEED;
  state.player.y = GROUND_Y - 105;
  triggerCameraPunch(state, 0.05, 0.25, 0.45);
  spawnImpactRing(state, 120, 190, 36, '#FFE05C', 2.2, 0.3);
  assert.equal(
    state.camera.impactRings.filter((r) => r.active).length,
    1,
    'Impact ring should activate from pool',
  );

  for (let i = 0; i < 45; i++) {
    stepCamera(state, 1 / 60);
  }

  assert.ok(state.camera.launchProgress > 0.85, `launchProgress should sweep near 1 (got ${state.camera.launchProgress})`);
  assert.ok(state.camera.lookAheadX > 8, `lookAheadX should advance at high speed (got ${state.camera.lookAheadX})`);
  assert.ok(state.camera.offsetY > 4, `offsetY should track high altitude (got ${state.camera.offsetY})`);
  assert.ok(Math.abs(state.camera.zoom - 1) < 0.05, `zoom should settle smoothly back near 1.0 (got ${state.camera.zoom})`);
  assert.equal(
    state.camera.impactRings.filter((r) => r.active).length,
    0,
    'Impact ring should deactivate after its duration',
  );
  assert.equal(state.camera.chromaticFlash, 0, 'Chromatic flash should decay cleanly to 0');
});

test('v8.0 Slide-Jump Vault Boost grants forward impulse, audio event, impact ring & Flow gain', () => {
  const rng = makeSeededRng(8001);
  const state = createInitialState(0, 'playing', 'stride');

  // Crouch / slide on ground
  stepSimulation(state, 1 / 60, { ...IDLE, duckHeld: true, duckJustPressed: true }, rng);
  assert.equal(state.player.isDucking, true, 'Player should be sliding on ground');

  // Jump out of slide -> Vault Boost!
  state.audioQueue.length = 0;
  stepSimulation(state, 1 / 60, { ...IDLE, jumpHeld: true, jumpJustPressed: true }, rng);

  assert.ok(
    state.player.vxImpulse >= VAULT_JUMP_IMPULSE * 0.85,
    `Slide-Jump Vault should grant vxImpulse (got ${state.player.vxImpulse})`,
  );
  assert.ok(state.player.vaultBoostTimer > 0.3, 'vaultBoostTimer should activate');
  assert.ok(state.flowMeter >= 13, `Vault should feed Flow meter (got ${state.flowMeter})`);
  assert.ok(
    state.audioQueue.some((e) => e.type === 'vault'),
    'Vault should emit vault audio event',
  );
  assert.ok(
    state.camera.impactRings.some((r) => r.active),
    'Vault should spawn a shockwave impact ring',
  );

  const hud = extractHudSnapshot(state);
  assert.equal(hud.vaultActive, true, 'HUD snapshot should expose vaultActive');
});

test('v8.0 Platform Edge-Catch Forgiveness catches near-miss platform lip landings', () => {
  const rng = makeSeededRng(8002);
  const state = createInitialState(0, 'playing', 'stride');
  state.hazardCooldown = 999;

  // Position elevated platform so player's right hitbox edge is 2px shy of the platform left edge
  // (Normally misses without Edge-Catch, but succeeds within EDGE_CATCH_MARGIN_PX = 5!)
  const platY = GROUND_Y - 50;
  state.player.y = platY - 2;
  state.player.vy = 140;
  state.player.onGround = false;
  state.platforms.push({
    id: 8801,
    x: state.player.x + state.player.width - 1, // 2px gap past inset (p.x + p.width - 3)
    y: platY,
    width: 72,
    height: 10,
    kind: 'solid',
  });

  stepSimulation(state, 1 / 60, IDLE, rng);
  assert.equal(state.player.onPlatform, true, '5px Edge-Catch Forgiveness should catch near-miss platform lip');
  assert.equal(state.player.y, platY, 'Player feet should snap cleanly to platform top');
});

test('v8.0 Drop-Through One-Way Platforms lets player tap Down to drop cleanly below', () => {
  const rng = makeSeededRng(8003);
  const state = createInitialState(0, 'playing', 'stride');
  state.hazardCooldown = 999;

  const platY = GROUND_Y - 52;
  state.platforms.push({
    id: 8802,
    x: state.player.x - 10,
    y: platY,
    width: 96,
    height: 10,
    kind: 'solid',
  });
  state.player.y = platY;
  state.player.vy = 0;
  state.player.onGround = true;
  state.player.onPlatform = true;

  // Tap Down on elevated platform -> Drop-Through!
  stepSimulation(state, 1 / 60, { ...IDLE, duckHeld: true, duckJustPressed: true }, rng);
  assert.equal(state.player.onPlatform, false, 'Player should detach from one-way platform');
  assert.ok(state.player.dropThroughTimer > 0, 'dropThroughTimer should activate');
  assert.ok(state.player.y > platY, `Player should drop below platform top (y=${state.player.y}, platY=${platY})`);

  // Even after releasing Down on the very next frame, dropThroughTimer prevents re-snapping onto the same platform
  stepSimulation(state, 1 / 60, IDLE, rng);
  assert.equal(state.player.onPlatform, false, 'Player should continue falling cleanly past the one-way platform');
});

test('v8.0 Apex Flow Overdrive triggers at 100%, awards 1.5x score bonus, exposes HUD state & resets on hit', () => {
  const rng = makeSeededRng(8004);
  const state = createInitialState(0, 'playing', 'stride');
  state.hazardCooldown = 999;

  addFlow(state, 50);
  assert.equal(state.flowMeter, 50);
  assert.equal(state.flowOverdriveTimer, 0);

  // Reaching 100% activates Apex Flow Overdrive
  addFlow(state, 50);
  assert.equal(state.flowOverdriveTimer, FLOW_OVERDRIVE_DURATION);
  assert.ok(
    state.audioQueue.some((e) => e.type === 'flowStart'),
    'Flow Overdrive activation should emit flowStart SFX',
  );

  const hudActive = extractHudSnapshot(state);
  assert.equal(hudActive.flowOverdriveActive, true);
  assert.ok(hudActive.flowOverdriveSeconds >= 7);
  assert.equal(hudActive.flowMeter, 100);

  // Verify distance bonus accrues while in Flow Overdrive
  const bonusBefore = state.bonusScore;
  stepSimulation(state, 0.25, IDLE, rng);
  assert.ok(state.bonusScore > bonusBefore, 'Apex Flow Overdrive should grant bonus score while running');
  assert.ok(state.flowOverdriveTimer < FLOW_OVERDRIVE_DURATION, 'Flow Overdrive timer should count down');

  // Taking damage resets Flow meter & Overdrive cleanly
  applyDamageToPlayer(state, rng);
  assert.equal(state.flowMeter, 0, 'Taking damage should reset Flow meter');
  assert.equal(state.flowOverdriveTimer, 0, 'Taking damage should end Flow Overdrive');
});

test('v8.1 Handcrafted rhythmic set-piece chunks spawn fair spaced multi-entity patterns', () => {
  const rng = makeSeededRng(8101);
  const state = createInitialState(0, 'playing', 'stride');
  state.player.shieldActive = true;
  state.runTime = 12;
  state.hazardCooldown = 0.05;
  state.platformCooldown = 999; // isolate hazard-chunk platform spawns

  let sawChunkPlatform = false;
  let sawMultiHazardChunk = false;

  for (let frame = 0; frame < 600; frame++) {
    state.player.invulnTimer = 2; // keep run alive across 10s of spawning
    const prevPlatforms = state.platforms.length;
    const prevHazards = state.hazards.length;
    stepSimulation(state, 1 / 60, IDLE, rng);
    if (state.platforms.length > prevPlatforms) {
      sawChunkPlatform = true;
    }
    if (state.hazards.length - prevHazards >= 2) {
      sawMultiHazardChunk = true;
    }
    // Verify newly spawned hazards maintain fair non-overlapping spacing
    for (let i = 0; i < state.hazards.length; i++) {
      for (let j = i + 1; j < state.hazards.length; j++) {
        const a = state.hazards[i];
        const b = state.hazards[j];
        if (a.stomped || b.stomped || a.kind === 'swooper' || b.kind === 'swooper') continue;
        const gap = Math.abs(a.x - b.x);
        assert.ok(gap >= 36, `Ground hazards should never spawn stacked unfairly (gap=${gap})`);
      }
    }
  }

  assert.ok(
    sawChunkPlatform || sawMultiHazardChunk,
    'Expected at least one handcrafted rhythmic set-piece chunk during 10s of play',
  );
});

test('v8.2 4-Plane 16-Bit Parallax layers resolve cleanly and exist on disk for both Web and Android', () => {
  const planes: ParallaxPlane[] = ['far', 'mid', 'near'];
  const backdropIds = Object.keys(BACKDROP_PATHS) as BackdropId[];
  assert.equal(backdropIds.length, 10, 'Expected all 10 biome backdrop IDs');
  assert.equal(CLOUDS_LAYER_PATH, './art/layers/clouds.webp');

  const webRoot = path.resolve(process.cwd(), 'public');
  const androidRoot = path.resolve(process.cwd(), 'android-native/app/src/main/assets');
  const stripRel = (p: string) => p.replace(/^\.\//, '');

  assert.ok(fs.existsSync(path.join(webRoot, stripRel(CLOUDS_LAYER_PATH))), 'Missing Web clouds.webp');
  assert.ok(fs.existsSync(path.join(androidRoot, stripRel(CLOUDS_LAYER_PATH))), 'Missing Android clouds.webp');

  for (const id of backdropIds) {
    for (const plane of planes) {
      const rel = getParallaxLayerPath(id, plane);
      assert.equal(rel, `./art/layers/${id}-${plane}.webp`);
      assert.ok(fs.existsSync(path.join(webRoot, stripRel(rel))), `Missing Web layer ${rel}`);
      assert.ok(fs.existsSync(path.join(androidRoot, stripRel(rel))), `Missing Android layer ${rel}`);
    }
  }
});

test('v8.2.1 getSmoothWorldScroll eliminates 60Hz/120Hz accumulator beat judder during gameplay', async () => {
  const { getSmoothWorldScroll } = await import('./render/backdropRenderer');
  const rng = makeSeededRng(8210);
  const state = createInitialState(0, 'playing', 'stride');
  state.hazardCooldown = 999;

  // Simulate slightly irregular 60Hz frame intervals (~16.4ms - 16.9ms) that previously caused 1x/2x/3x scroll steps
  const frameDts = [0.0164, 0.0168, 0.0166, 0.0165, 0.0169, 0.0164, 0.0167, 0.0166, 0.0165, 0.0168];
  let prevSmooth = getSmoothWorldScroll(state);
  const perSecondRates: number[] = [];

  for (const dt of frameDts) {
    stepSimulation(state, dt, IDLE, rng);
    const currSmooth = getSmoothWorldScroll(state);
    const delta = currSmooth - prevSmooth;
    assert.ok(delta > 0, 'Smooth scroll should advance strictly every frame');
    perSecondRates.push(delta / dt);
    prevSmooth = currSmooth;
  }

  const minRate = Math.min(...perSecondRates);
  const maxRate = Math.max(...perSecondRates);
  const spread = (maxRate - minRate) / minRate;
  assert.ok(
    spread < 0.06,
    `Smooth scroll velocity should stay rock-steady frame-to-frame (spread=${spread.toFixed(4)}, min=${minRate.toFixed(1)}, max=${maxRate.toFixed(1)})`,
  );
});

test('v8.5 Ultra-smooth biome transitions: pre-arrival continuity, staggered horizon-first wave, and perceptual color blend', async () => {
  const {
    BiomeTransitionController,
    lerpColorPerceptual,
    smootherstep,
  } = await import('./render/biomeTransition');
  const { BIOMES, BACKDROP_CROSSFADE_SECONDS, DISTANCE_PER_ZONE } = await import('./constants');

  assert.equal(smootherstep(0), 0);
  assert.equal(smootherstep(0.5), 0.5);
  assert.equal(smootherstep(1), 1);
  // Quintic smootherstep starts and ends gentler than linear
  assert.ok(smootherstep(0.1) < 0.02, 'smootherstep should ease softly at start');
  assert.ok(smootherstep(0.9) > 0.98, 'smootherstep should ease softly at end');

  // Perceptual gamma-2.0 blend stays brighter than naive sRGB average for complementary colors
  const midRgb = lerpColorPerceptual('#FF0000', '#00FF00', 0.5);
  const r = parseInt(midRgb.slice(1, 3), 16);
  const g = parseInt(midRgb.slice(3, 5), 16);
  assert.ok(r > 170 && g > 170, `Perceptual midpoint should avoid muddy gray dip (got ${midRgb})`);

  const ctrl = new BiomeTransitionController();
  // Approach zone boundary (395m out of 400m -> anticipatory pre-warm active)
  const preFrame = ctrl.update({
    elapsed: 10.0,
    targetId: 'highlands',
    targetPalette: BIOMES[0],
    zoneIndex: 0,
    isTitle: false,
    distance: DISTANCE_PER_ZONE - 5,
    allowAnticipation: true,
  });
  assert.notEqual(
    preFrame.palette.skyTop,
    BIOMES[0].skyTop,
    'Pre-arrival anticipation should gently begin shifting sky before zone boundary',
  );

  // Exact frame crossing into Zone 1 (Amber Canyon): ZERO color jump!
  const crossFrame = ctrl.update({
    elapsed: 10.0,
    targetId: 'canyon',
    targetPalette: BIOMES[1],
    zoneIndex: 1,
    isTitle: false,
    distance: DISTANCE_PER_ZONE,
    allowAnticipation: true,
  });
  assert.equal(crossFrame.isTransitioning, true);
  assert.equal(
    crossFrame.palette.skyTop,
    preFrame.palette.skyTop,
    'Crossing biome boundary must snapshot last rendered palette with zero single-frame jump',
  );

  // Mid-transition (~35% through): Horizon-First staggered wave orders farT > midT > nearT!
  const midFrame = ctrl.update({
    elapsed: 10.0 + BACKDROP_CROSSFADE_SECONDS * 0.35,
    targetId: 'canyon',
    targetPalette: BIOMES[1],
    zoneIndex: 1,
    isTitle: false,
    distance: DISTANCE_PER_ZONE + 50,
    allowAnticipation: true,
  });
  assert.ok(
    midFrame.farT > midFrame.midT && midFrame.midT > midFrame.nearT,
    `Expected horizon-first depth wave farT(${midFrame.farT.toFixed(2)}) > midT(${midFrame.midT.toFixed(2)}) > nearT(${midFrame.nearT.toFixed(2)})`,
  );
  assert.ok(midFrame.bridgeMistAlpha > 0.1, 'Atmospheric transition bridge mist should cushion midpoint');

  // After full crossfade duration: settles cleanly onto destination biome
  const doneFrame = ctrl.update({
    elapsed: 10.0 + BACKDROP_CROSSFADE_SECONDS + 0.1,
    targetId: 'canyon',
    targetPalette: BIOMES[1],
    zoneIndex: 1,
    isTitle: false,
    distance: DISTANCE_PER_ZONE + 120,
    allowAnticipation: true,
  });
  assert.equal(doneFrame.isTransitioning, false);
  assert.equal(doneFrame.palette.skyTop, BIOMES[1].skyTop);
});

test('v8.5 Plastic Brick Mode: defines PLASTIC_BIOME_PALETTE, persists theme setting, and toggles audio snap mode', async () => {
  const {
    createDefaultWeatherSettings,
    loadWeatherSettings,
    PLASTIC_BIOME_PALETTE,
    saveWeatherSettings,
  } = await import('./weather');
  const { ChiptuneAudio } = await import('./audio');

  assert.equal(PLASTIC_BIOME_PALETTE.name, 'BRICK WORLD');
  assert.equal(PLASTIC_BIOME_PALETTE.grassTop, '#28B848');

  const store = new Map<string, string>();
  const origWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    },
  };
  try {
    const settings = { ...createDefaultWeatherSettings(), theme: 'plastic' as const };
    saveWeatherSettings(settings);
    const loaded = loadWeatherSettings();
    assert.equal(loaded.theme, 'plastic', 'Plastic theme should persist cleanly through localStorage');
  } finally {
    (globalThis as { window?: unknown }).window = origWindow;
  }

  const audio = new ChiptuneAudio();
  assert.equal(audio.isPlasticMode(), false);
  audio.setPlasticMode(true);
  assert.equal(audio.isPlasticMode(), true);
});

test('Architecture refactor: colorUtils parsing/interpolation, storage helpers, and zero-alloc BiomeTransitionFrame reuse', async () => {
  const { hexToRgba, lerpColorPerceptual, mixHex, parseHexRgb } = await import('./render/colorUtils');
  const {
    loadBestDistance,
    loadBestScore,
    loadCharacter,
    loadModeBestScores,
    loadMuted,
    loadTouchControlsPref,
    saveBestDistance,
    saveBestScore,
    saveCharacter,
    saveModeBestScores,
    saveMuted,
    saveTouchControlsPref,
  } = await import('./storage');
  const { BiomeTransitionController } = await import('./render/biomeTransition');
  const { BIOMES } = await import('./constants');

  assert.deepEqual(parseHexRgb('#102030'), [16, 32, 48]);
  assert.deepEqual(parseHexRgb('bad'), [128, 128, 128]);
  assert.equal(hexToRgba('#FF8000', 0.5), 'rgba(255,128,0,0.500)');
  assert.equal(mixHex('#000000', '#FFFFFF', 0.5), 'rgb(128,128,128)');
  assert.equal(lerpColorPerceptual('#123456', '#ABCDEF', 0), '#123456');
  assert.equal(lerpColorPerceptual('#123456', '#ABCDEF', 1), '#ABCDEF');

  const store = new Map<string, string>();
  const origWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    },
  };
  try {
    saveBestScore(12345.6);
    assert.equal(loadBestScore(), 12346);
    saveBestDistance(987.9);
    assert.equal(loadBestDistance(), 987);
    saveMuted(true);
    assert.equal(loadMuted(), true);
    saveCharacter('volt');
    assert.equal(loadCharacter(), 'volt');
    assert.equal(loadTouchControlsPref(), true);
    saveTouchControlsPref(false);
    assert.equal(loadTouchControlsPref(), false);
    saveModeBestScores({ endless: 500, daily: 400, hardcore: 300, bossRush: 200, odyssey: 100 });
    assert.deepEqual(loadModeBestScores(999), {
      endless: 500,
      daily: 400,
      hardcore: 300,
      bossRush: 200,
      odyssey: 100,
    });
  } finally {
    (globalThis as { window?: unknown }).window = origWindow;
  }

  // BiomeTransitionController reuses its frame scratch buffer across frames without losing snapshot integrity
  const ctrl = new BiomeTransitionController();
  const f1 = ctrl.update({
    elapsed: 1.0,
    targetId: 'highlands',
    targetPalette: BIOMES[0],
    zoneIndex: 0,
    isTitle: false,
    distance: 10,
    allowAnticipation: true,
  });
  const f2 = ctrl.update({
    elapsed: 1.5,
    targetId: 'canyon',
    targetPalette: BIOMES[1],
    zoneIndex: 1,
    isTitle: false,
    distance: 405,
    allowAnticipation: true,
  });
  assert.equal(f1, f2, 'BiomeTransitionController.update should reuse its frameScratch object');
  assert.equal(f2.isTransitioning, true);
  assert.equal(f2.fromPalette.skyTop, BIOMES[0].skyTop);
  assert.equal(f2.toPalette.skyTop, BIOMES[1].skyTop);
});

test('v8.8 Kinetic Overdrive: Boost Ring refreshes Air Dash, surges momentum, builds Trick Chain & exposes HUD state', async () => {
  const { ChiptuneAudio } = await import('./audio');
  const state = startNewRun(createInitialState(0, 'title', 'stride'));
  state.player.dashCooldown = 1.8;
  state.player.onGround = false;
  state.player.y = GROUND_Y - 52;
  state.player.vy = 20;
  state.pickups.push({
    id: 9001,
    kind: 'boostRing',
    x: state.player.x + 2,
    y: state.player.y - 20,
    width: 22,
    height: 28,
    bobOffset: 0,
    collected: false,
  });

  stepSimulation(state, 1 / 60, IDLE, () => 0.5);

  assert.equal(state.boostRingsPassed, 1, 'Boost Ring pass should be recorded');
  assert.equal(state.player.dashCooldown, 0, 'Boost Ring should immediately refresh Air Dash cooldown');
  assert.ok(state.player.vxImpulse >= 60, 'Boost Ring should grant forward velocity surge');
  assert.ok(state.player.boostRingTimer > 0.4, 'Boost Ring surge timer should be active');
  assert.ok(state.flowMeter >= 20, 'Boost Ring should grant Flow charge');
  assert.equal(state.trickChain, 1, 'Boost Ring should register a Style Trick Chain entry');
  assert.equal(state.lastTrickLabel, 'BOOST RING!');
  assert.ok(state.afterimages.some((a) => a.active), 'Boost Ring should emit a Hero Afterimage echo');
  assert.ok(
    state.audioQueue.some((ev) => ev.type === 'boostRing'),
    'Boost Ring should queue boostRing audio event',
  );

  const hud = extractHudSnapshot(state);
  assert.equal(hud.boostRingActive, true);
  assert.equal(hud.trickChain, 1);
  assert.equal(hud.lastTrickLabel, 'BOOST RING!');

  // Adaptive vertical audio intensity state check
  const audio = new ChiptuneAudio();
  assert.equal(audio.getIntensity(), 0);
  audio.setIntensity(2);
  assert.equal(audio.getIntensity(), 2);
});

test('v8.8 Kinetic Overdrive: Meteor Fast-Fall Stomp blasts adjacent enemies, Electric Graze escalates Trick Chain & Celeste Dash pops onto ledges', () => {
  const state = startNewRun(createInitialState(0, 'title', 'stride'));
  state.hazards.length = 0;
  // 1) Meteor Fast-Fall Stomp radial shockwave knocks out adjacent hopper!
  state.player.onGround = false;
  state.player.y = GROUND_Y - 17;
  state.player.vy = 260;
  state.player.slamArmed = true;
  state.player.slamFallStartY = GROUND_Y - 90;
  state.hazards.push(
    {
      id: 9101,
      kind: 'hopper',
      x: state.player.x,
      y: GROUND_Y - 16,
      width: 18,
      height: 16,
      baseY: GROUND_Y - 16,
      vx: 0,
      vy: 0,
      phaseTimer: 1,
      telegraphTimer: 0,
      telegraphSounded: true,
      isActive: false,
      stomped: false,
      koTimer: 0,
      koVx: 0,
      koVy: 0,
      hitFlash: 0,
    },
    {
      id: 9102,
      kind: 'hopper',
      x: state.player.x + 34,
      y: GROUND_Y - 16,
      width: 18,
      height: 16,
      baseY: GROUND_Y - 16,
      vx: 0,
      vy: 0,
      phaseTimer: 1,
      telegraphTimer: 0,
      telegraphSounded: true,
      isActive: false,
      stomped: false,
      koTimer: 0,
      koVx: 0,
      koVy: 0,
      hitFlash: 0,
    },
  );
  stepSimulation(state, 1 / 60, { ...IDLE, duckHeld: true }, () => 0.5);
  assert.equal(state.hazards[0].stomped, true, 'Primary hopper should be stomped');
  assert.equal(state.hazards[1].stomped, true, 'Adjacent hopper within METEOR_STOMP_RADIUS should be blasted');
  assert.equal(state.lastTrickLabel, 'METEOR STOMP!');
  assert.equal(state.trickChain, 1);

  // 2) Electric Near-Miss GRAZE fires graze event and increments Trick Chain to 2
  state.hitstopTimer = 0;
  state.audioQueue.length = 0;
  state.hazards.length = 0;
  state.player.onGround = false;
  state.player.y = GROUND_Y - 24;
  state.player.vy = -10;
  state.hazards.push({
    id: 9103,
    kind: 'spike',
    x: state.player.x + 2,
    y: GROUND_Y - 16,
    width: 14,
    height: 16,
    baseY: GROUND_Y - 16,
    vx: 0,
    vy: 0,
    phaseTimer: 0,
    telegraphTimer: 0,
    telegraphSounded: true,
    isActive: true,
    stomped: false,
    koTimer: 0,
    koVx: 0,
    koVy: 0,
    hitFlash: 0,
  });
  stepSimulation(state, 1 / 60, IDLE, () => 0.5);
  assert.equal(state.trickChain, 2, 'Graze should chain cleanly after Meteor Stomp');
  assert.equal(state.lastTrickLabel, 'GRAZE!');
  assert.ok(
    state.audioQueue.some((ev) => ev.type === 'graze'),
    'Near-miss should queue dedicated electric graze audio event',
  );

  // 3) Celeste Dash Ledge-Pop snaps dashing hero cleanly onto a clipped platform lip
  state.platforms.length = 0;
  state.hazards.length = 0;
  state.player.dashTimer = 0.12;
  state.player.onGround = false;
  state.player.y = GROUND_Y - 40;
  state.platforms.push({
    id: 9201,
    x: state.player.x - 4,
    y: GROUND_Y - 46, // hero feet 6px below platform top (within DASH_LEDGE_POP_PX = 9)
    width: 64,
    height: 10,
    kind: 'solid',
  });
  stepSimulation(state, 1 / 60, IDLE, () => 0.5);
  assert.equal(state.player.onPlatform, true, 'Dashing hero clipping platform top lip should pop onto ledge');
  assert.equal(state.player.y, GROUND_Y - 46);
});




