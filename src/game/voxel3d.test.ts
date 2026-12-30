import assert from 'node:assert/strict';
import test from 'node:test';
import { BIOMES, GROUND_Y } from './constants';
import { createInitialState, startNewRun, stepSimulation } from './engine';
import {
  buildScene3D,
  buildVoxelSpriteModel,
  computeCamera3D,
  computePixelDepthMap,
  computeSky3DParams,
  emitBoss3DModel,
  emitEnemy3DModel,
  emitHero3DModel,
  emitPet3DModel,
  emitPickup3DModel,
  getBiomeArchetype,
  projectPointToScreen,
  VoxelSceneBatch,
  worldYFrom2D,
} from './render/voxel3d';
import { BOSS_OMEGA_PALETTE, BOSS_OMEGA_SPRITE, CHARACTER_SPRITES } from './sprites';
import {
  createDefaultWeatherSettings,
  loadWeatherSettings,
  NEON_BIOME_PALETTE,
  PLASTIC_BIOME_PALETTE,
  saveWeatherSettings,
  WEATHER_STORAGE_KEY,
} from './weather';

test('3D Math & Lateral Camera: straight side-scrolling camera produces valid finite matrices, zero yaw & dynamic FOV boosts', () => {
  const base = startNewRun(createInitialState(0, 'title', 'stride'));
  base.elapsed = 12.5;
  base.camera.launchProgress = 1;

  const lateral = computeCamera3D(base, 'landscape', 16 / 9);
  const portrait = computeCamera3D(base, 'portrait', 9 / 19.5);

  for (const cam of [lateral, portrait]) {
    assert.ok(cam.fovDeg >= 34 && cam.fovDeg <= 60, `unexpected fov ${cam.fovDeg}`);
    assert.equal(cam.yawDeg, 0, 'Lateral 3D camera must have zero horizontal yaw');
    assert.ok(Math.abs(cam.eye.x - cam.target.x) < 1e-3, 'Lateral 3D camera eye.x must align with target.x');
    assert.ok(cam.pitchDeg <= 0 && cam.pitchDeg > -8, `Lateral pitch should stay nearly level (got ${cam.pitchDeg})`);
    for (let i = 0; i < 16; i++) {
      assert.ok(Number.isFinite(cam.viewProj[i]), `non-finite viewProj[${i}]`);
    }
  }

  // Air Dash & Apex Flow Overdrive dynamically widen 3D camera FOV
  const baseFov = lateral.fovDeg;
  base.player.dashTimer = 0.14;
  base.flowOverdriveTimer = 4.0;
  const boosted = computeCamera3D(base, 'landscape', 16 / 9);
  assert.ok(boosted.fovDeg > baseFov + 3.0, 'Dash + Flow should widen 3D FOV');

  // Projecting the player's world feet point maps inside the visible viewport
  const p = projectPointToScreen(
    lateral.viewProj,
    base.player.x + base.player.width * 0.5,
    worldYFrom2D(base.player.y),
    0,
    1280,
    720,
  );
  assert.equal(p.visible, true);
  assert.ok(p.x > 0 && p.x < 1280, `projected player X ${p.x} out of bounds`);
  assert.ok(p.y > 0 && p.y < 720, `projected player Y ${p.y} out of bounds`);
});

test('3D Sculpted Voxelizer: Manhattan distance inflation thickens core pixels and greedy meshing reduces instance count', () => {
  const hero = CHARACTER_SPRITES.stride;
  const grid = hero.frames.run[0];
  const { dist, maxDist } = computePixelDepthMap(grid);
  assert.ok(maxDist >= 2, 'Hero sprite should have interior core pixels with dist >= 2');

  let solidPixels = 0;
  for (let i = 0; i < dist.length; i++) {
    if (dist[i] > 0) solidPixels++;
  }

  const model = buildVoxelSpriteModel(grid, hero.palette);
  const cached = buildVoxelSpriteModel(grid, hero.palette);
  assert.equal(model, cached, 'Voxel model should be WeakMap-cached for zero per-frame allocations');
  assert.ok(model.spans.length > 0);
  assert.ok(
    model.spans.length < solidPixels * 0.85,
    `Greedy horizontal merging should compress ${solidPixels} pixels into fewer spans (got ${model.spans.length})`,
  );

  // Interior spans should be thicker in Z than silhouette outline spans
  let minSz = Infinity;
  let maxSz = 0;
  for (const s of model.spans) {
    if (s.sz < minSz) minSz = s.sz;
    if (s.sz > maxSz) maxSz = s.sz;
  }
  assert.ok(maxSz > minSz, `Expected sculpted Z depth variation (${minSz} vs ${maxSz})`);

  // Boss sprites also voxelize cleanly with deeper boss profile
  const omegaModel = buildVoxelSpriteModel(BOSS_OMEGA_SPRITE, BOSS_OMEGA_PALETTE);
  assert.ok(omegaModel.spans.length > 20);
});

test('3D Diorama Scene Builder: generates rich geometry across all themes, platforms, hazards, pickups, boss & weather', () => {
  const state = startNewRun(createInitialState(0, 'title', 'stride'));
  state.hatId = 'crown';
  state.capeId = 'hero';
  state.petId = 'fox';
  state.player.shieldActive = true;
  state.platforms.push(
    { id: 101, x: 160, y: 170, width: 64, height: 10, kind: 'solid' },
    { id: 102, x: 240, y: 185, width: 42, height: 10, kind: 'spring', springAnimTimer: 0.2 },
    { id: 103, x: 310, y: 150, width: 88, height: 8, kind: 'zipRail' },
  );
  state.hazards.push(
    {
      id: 201,
      kind: 'spike',
      x: 200,
      y: GROUND_Y - 14,
      width: 24,
      height: 14,
      baseY: GROUND_Y - 14,
      vx: 0,
      vy: 0,
      phaseTimer: 0,
      telegraphTimer: 0,
      telegraphSounded: false,
      isActive: true,
      stomped: false,
      koTimer: 0,
      koVx: 0,
      koVy: 0,
      hitFlash: 0,
    },
    {
      id: 202,
      kind: 'flame',
      x: 280,
      y: GROUND_Y - 26,
      width: 14,
      height: 26,
      baseY: GROUND_Y - 26,
      vx: 0,
      vy: 0,
      phaseTimer: 0,
      telegraphTimer: 0,
      telegraphSounded: false,
      isActive: true,
      stomped: false,
      koTimer: 0,
      koVx: 0,
      koVy: 0,
      hitFlash: 0,
    },
  );
  state.pickups.push(
    { id: 301, kind: 'coin', x: 180, y: 150, width: 12, height: 12, bobOffset: 0, collected: false },
    { id: 302, kind: 'starCoin', x: 220, y: 130, width: 16, height: 16, bobOffset: 1, collected: false },
  );
  state.boss = {
    id: 401,
    kind: 'omega',
    name: 'OMEGA ECLIPSE',
    x: 340,
    y: 120,
    targetX: 340,
    baseY: 120,
    width: 44,
    height: 44,
    hp: 6,
    maxHp: 8,
    attackTimer: 1,
    phaseTimer: 0,
    hitFlash: 0,
    stompCooldown: 0,
    pendingLevel: 8,
    enraged: true,
  };

  stepSimulation(state, 1 / 60, {
    jumpHeld: false,
    jumpJustPressed: false,
    jumpJustReleased: false,
    duckHeld: false,
    duckJustPressed: false,
  });

  const batch = new VoxelSceneBatch();

  // Classic Highlands
  const classicSky = buildScene3D(batch, state, BIOMES[0], {
    winterTheme: false,
    christmasTheme: false,
    neonTheme: false,
    plasticTheme: false,
    nightFactor: 0.1,
  });
  assert.ok(batch.boxCount > 150, `Expected rich classic 3D scene boxes, got ${batch.boxCount}`);
  assert.ok(batch.pyramidCount > 10, `Expected 3D spikes/trees/mountains pyramids, got ${batch.pyramidCount}`);
  assert.ok(batch.prismCount >= 2, `Expected 3D coins/flames prisms, got ${batch.prismCount}`);
  assert.equal(classicSky.celestialMode, 0);

  // Neon Overdrive
  const neonSky = buildScene3D(batch, state, NEON_BIOME_PALETTE, {
    winterTheme: false,
    christmasTheme: false,
    neonTheme: true,
    plasticTheme: false,
    nightFactor: 0.8,
  });
  assert.equal(neonSky.celestialMode, 3, 'Neon theme should activate synthwave striped sun');
  assert.ok(batch.boxCount > 180, 'Neon theme should emit synthwave horizon grid and neon towers');

  // Plastic Brick Mode
  buildScene3D(batch, state, PLASTIC_BIOME_PALETTE, {
    winterTheme: false,
    christmasTheme: false,
    neonTheme: false,
    plasticTheme: true,
    nightFactor: 0,
  });
  assert.ok(batch.prismCount > 80, 'Plastic Brick 3D mode should emit cylindrical ABS studs across track and platforms');
});

test('3D Mode Persistence: render3D persists cleanly with backwards-compatible defaults', () => {
  const store = new Map<string, string>();
  const mockWin = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    },
  };
  const prevWin = (globalThis as unknown as { window?: unknown }).window;
  (globalThis as unknown as { window?: unknown }).window = mockWin;
  try {
    const def = createDefaultWeatherSettings();
    assert.equal(def.render3D, false);

    // Legacy v8.6 / beta stored JSON (with or without old camera3D field) loads safely
    store.set(WEATHER_STORAGE_KEY, JSON.stringify({ theme: 'neon', timeOfDay: 'night', camera3D: 'chase' }));
    const legacy = loadWeatherSettings();
    assert.equal(legacy.theme, 'neon');
    assert.equal(legacy.render3D, false);

    // Persisting 3D mode round-trips accurately
    saveWeatherSettings({ ...legacy, render3D: true });
    const reloaded = loadWeatherSettings();
    assert.equal(reloaded.render3D, true);
  } finally {
    (globalThis as unknown as { window?: unknown }).window = prevWin;
  }
});

test('3D Aspect-Adaptive Framing: Lateral 3D keeps Hero cleanly inside viewport on Portrait phones, 4:3 iPads, and 16:9', () => {
  const st = startNewRun(createInitialState(0, 'title', 'stride'));
  st.elapsed = 14;
  st.camera.launchProgress = 1;
  st.camera.lookAheadX = 24;

  const cases: Array<{ label: string; mode: 'portrait' | 'landscape'; w: number; h: number }> = [
    { label: '9:21 tall portrait', mode: 'portrait', w: 1080, h: 2520 },
    { label: '9:19.5 iPhone portrait', mode: 'portrait', w: 390, h: 844 },
    { label: '4:3 iPad landscape', mode: 'landscape', w: 1024, h: 768 },
    { label: '16:9 desktop landscape', mode: 'landscape', w: 1280, h: 720 },
  ];

  for (const c of cases) {
    const cam = computeCamera3D(st, c.mode, c.w / c.h);
    const heroX = st.player.x + st.player.width * 0.5;
    const feet = projectPointToScreen(cam.viewProj, heroX, worldYFrom2D(st.player.y), 0, c.w, c.h, cam.proj[5]);
    assert.equal(feet.visible, true, `lateral hero invisible on ${c.label}`);
    const xFrac = feet.x / c.w;
    const yFrac = feet.y / c.h;
    assert.ok(
      xFrac >= 0.06 && xFrac <= 0.45,
      `lateral hero X=${xFrac.toFixed(3)} clipped on ${c.label}`,
    );
    assert.ok(
      yFrac >= 0.15 && yFrac <= 0.94,
      `lateral hero Y=${yFrac.toFixed(3)} out of bounds on ${c.label}`,
    );
  }
});

test('3D Biome Archetypes, Daytime Star Gating & Dynamic Lights: Frost Tundra (#4) vs Volcanic Forge (#5) map accurately', () => {
  const st = startNewRun(createInitialState(0, 'title', 'stride'));
  const flags = {
    winterTheme: false,
    christmasTheme: false,
    neonTheme: false,
    plasticTheme: false,
    nightFactor: 0.1,
  };

  st.zoneIndex = 4;
  assert.equal(getBiomeArchetype(st, flags), 'frost', 'BIOMES[4] must map to Frost Tundra');
  const frostSky = computeSky3DParams(st, BIOMES[4], flags);
  assert.ok(frostSky.auroraAlpha > 0.3, 'Frost Tundra should display Aurora Borealis');

  st.zoneIndex = 5;
  assert.equal(getBiomeArchetype(st, flags), 'volcanic', 'BIOMES[5] must map to Volcanic Forge');
  const volcanicSky = computeSky3DParams(st, BIOMES[5], flags);
  assert.ok((volcanicSky.accentLightRadius ?? 0) > 40, 'Volcanic Forge should illuminate track with magma accent light');

  // Daytime star gating in Highland Meadows: nf=0.1 must have zero stars, nf=0.85 must have bright stars!
  st.zoneIndex = 0;
  const daySky = computeSky3DParams(st, BIOMES[0], { ...flags, nightFactor: 0.1 });
  assert.equal(daySky.starAlpha, 0, 'Daytime Highland Meadows must not render stray stars');
  const nightSky = computeSky3DParams(st, BIOMES[0], { ...flags, nightFactor: 0.85 });
  assert.ok(nightSky.starAlpha > 0.7, `Nighttime sky should render stars (got ${nightSky.starAlpha})`);

  // Flow Overdrive activates Hero dynamic local point light
  st.flowOverdriveTimer = 3.0;
  const flowSky = computeSky3DParams(st, BIOMES[0], flags);
  assert.ok((flowSky.heroLightRadius ?? 0) >= 60, 'Flow Overdrive should emit dynamic hero light');
});

test('3D Articulated Models: all 8 Heroes, Enemies, 8 Bosses, 6 Pets & 7 Power-ups emit genuine multi-part 3D geometry', () => {
  const batch = new VoxelSceneBatch();

  // 1. All 8 Heroes (including Custom Hero) animate across stride & crouch cleanly
  const heroes = ['stride', 'lily', 'knight', 'ninja', 'astro', 'volt', 'golem', 'custom'] as const;
  for (const id of heroes) {
    batch.reset();
    const pal = CHARACTER_SPRITES[id === 'custom' ? 'stride' : id].palette;
    emitHero3DModel(batch, id, pal, { name: 'Nova', gender: 'female', skinId: 'warm', hairId: 'blue', scarfId: 'red', outfitId: 'classic' }, {
      px: 90,
      py: 0,
      pz: 0,
      scaleX: 1.12,
      scaleY: 1.12,
      rotZ: 0,
      runCycleDist: 10,
      onGround: true,
      isDucking: false,
      elapsed: 2.5,
      whiteFlash: false,
      emissiveBoost: 0,
      glossBoost: 0,
    });
    const standTotal = batch.boxCount + batch.pyramidCount + batch.prismCount;
    assert.ok(standTotal >= 14, `Hero ${id} should emit >=14 articulated 3D parts, got ${standTotal}`);
    // Record first leg X at stride=10 vs stride=26 to verify real limb articulation!
    const legX1 = batch.boxData[0];

    batch.reset();
    emitHero3DModel(batch, id, pal, undefined, {
      px: 90,
      py: 0,
      pz: 0,
      scaleX: 1.12,
      scaleY: 1.12,
      rotZ: 0,
      runCycleDist: 26,
      onGround: true,
      isDucking: false,
      elapsed: 2.8,
      whiteFlash: false,
      emissiveBoost: 0,
      glossBoost: 0,
    });
    const legX2 = batch.boxData[0];
    assert.notEqual(legX1, legX2, `Hero ${id} legs must swing dynamically across runCycleDist`);
  }

  // 2. Hopper & Swooper enemies
  for (const kind of ['hopper', 'swooper'] as const) {
    batch.reset();
    emitEnemy3DModel(batch, kind, 240, 0, 1.8, 7, {
      crouch: false,
      stomped: false,
      koSpin: 0,
      whiteFlash: false,
      neonTheme: false,
      christmasTheme: false,
      plasticTheme: false,
    });
    const total = batch.boxCount + batch.pyramidCount + batch.prismCount;
    assert.ok(total >= 9, `Enemy ${kind} should emit >=9 articulated 3D parts, got ${total}`);
  }

  // 3. All 8 Bosses
  const bosses = ['beetle', 'golem', 'drone', 'wyrm', 'krampus', 'kraken', 'automaton', 'omega'] as const;
  for (const kind of bosses) {
    batch.reset();
    emitBoss3DModel(batch, kind, 360, 0, 48, 44, 3.4, {
      whiteFlash: false,
      enraged: true,
      omegaPhase: 3,
    });
    const total = batch.boxCount + batch.pyramidCount + batch.prismCount;
    assert.ok(total >= 7, `Boss ${kind} should emit >=7 articulated 3D parts, got ${total}`);
  }

  // 4. All 6 Pets
  const pets = ['fox', 'owl', 'dragon', 'reindeer', 'cyberCat', 'phoenix'] as const;
  for (const pet of pets) {
    batch.reset();
    emitPet3DModel(batch, pet, 64, 12, -7.5, 4.1);
    const total = batch.boxCount + batch.pyramidCount + batch.prismCount;
    assert.ok(total >= 5, `Pet ${pet} should emit >=5 articulated 3D parts, got ${total}`);
  }

  // 5. All 7 Non-Coin Pickups
  const pickups = ['shield', 'heart', 'magnet', 'gift', 'doubleScore', 'slowMo', 'turboDash'] as const;
  for (const pk of pickups) {
    batch.reset();
    emitPickup3DModel(batch, pk, 200, 32, 1.2);
    const total = batch.boxCount + batch.pyramidCount + batch.prismCount;
    assert.ok(total >= 2, `Pickup ${pk} should emit >=2 sculpted 3D parts, got ${total}`);
  }
});

test('Weather Rain Lens & 3D Splashes: sky params carry rain/storm intensity and emit ground + platform splash crowns', () => {
  const state = createInitialState();
  state.weather.current = 'clear';
  state.weather.intensity = 0;
  state.weather.wetness = 0;

  const clearFlags = {
    winterTheme: false,
    christmasTheme: false,
    neonTheme: false,
    plasticTheme: false,
    nightFactor: 0.1,
  };
  const clearBatch = new VoxelSceneBatch();
  const clearSky = buildScene3D(clearBatch, state, BIOMES[0], clearFlags);
  assert.equal(clearSky.rainIntensity, 0);
  assert.equal(clearSky.stormFactor, 0);
  const clearPrisms = clearBatch.prismCount;

  // Enable Storm with a visible platform and verify rain lens uniforms + splash prism/box geometry
  state.weather.current = 'storm';
  state.weather.intensity = 1;
  state.weather.wetness = 0.85;
  state.weather.windVx = -70;
  state.platforms.push({
    id: 901,
    x: 160,
    y: 160,
    width: 84,
    height: 10,
    kind: 'solid',
    crumbleTimer: 0,
    collapsed: false,
  });

  const stormBatch = new VoxelSceneBatch();
  const stormSky = buildScene3D(stormBatch, state, BIOMES[0], {
    ...clearFlags,
    nightFactor: 0.2,
  });
  assert.equal(stormSky.rainIntensity, 1);
  assert.equal(stormSky.stormFactor, 1);
  assert.ok((stormSky.rainWind ?? 0) < 0, 'Expected negative wind slant in stormSky.rainWind');
  assert.ok(
    stormBatch.prismCount > clearPrisms + 15,
    `Expected ground + platform splash ripple prisms in Storm (clear=${clearPrisms}, storm=${stormBatch.prismCount})`,
  );

  // When rain stops while surfaces are still wet, lens droplets should linger and gradually fade
  state.weather.current = 'clear';
  state.weather.intensity = 0;
  state.weather.wetness = 0.6;
  const dryingSky = computeSky3DParams(state, BIOMES[0], clearFlags);
  assert.ok((dryingSky.rainIntensity ?? 0) > 0.15 && (dryingSky.rainIntensity ?? 0) < 0.4);
});

test('3D Volumetric Sun Shafts: scale cleanly across clear day, golden sunset, neon, storm & deep night', () => {
  const state = startNewRun(createInitialState(0, 'title', 'stride'));
  state.weather.current = 'clear';
  state.weather.intensity = 0;
  state.weather.wetness = 0;
  state.weather.fogDensity = 0;
  state.weather.snowAccumulation = 0;

  const baseFlags = {
    winterTheme: false,
    christmasTheme: false,
    neonTheme: false,
    plasticTheme: false,
    nightFactor: 0.05,
  };

  const daySky = computeSky3DParams(state, BIOMES[0], baseFlags);
  const sunsetSky = computeSky3DParams(state, BIOMES[0], { ...baseFlags, nightFactor: 0.45 });
  const nightSky = computeSky3DParams(state, BIOMES[0], { ...baseFlags, nightFactor: 0.98 });
  const neonSky = computeSky3DParams(state, NEON_BIOME_PALETTE, { ...baseFlags, neonTheme: true });

  assert.ok((daySky.sunShaftStrength ?? 0) > 0.2, `Expected clear day sunShaftStrength > 0.2 (got ${daySky.sunShaftStrength})`);
  assert.ok(
    (sunsetSky.sunShaftStrength ?? 0) > (nightSky.sunShaftStrength ?? 0) + 0.1,
    `Expected sunset sun shafts (${sunsetSky.sunShaftStrength}) stronger than deep night (${nightSky.sunShaftStrength})`,
  );
  assert.ok((nightSky.sunShaftStrength ?? 0) < 0.08, `Expected minimal sun shafts at deep night (got ${nightSky.sunShaftStrength})`);
  assert.ok((neonSky.sunShaftStrength ?? 0) >= 0.2, `Expected synthwave neon sun shafts >= 0.2 (got ${neonSky.sunShaftStrength})`);

  // Storm wetness & fog should strongly dampen daylight sun shafts
  state.weather.current = 'storm';
  state.weather.intensity = 1;
  state.weather.wetness = 0.9;
  state.weather.fogDensity = 0.7;
  const stormSky = computeSky3DParams(state, BIOMES[0], baseFlags);
  assert.ok(
    (stormSky.sunShaftStrength ?? 0) < (daySky.sunShaftStrength ?? 0) * 0.25,
    `Expected storm (${stormSky.sunShaftStrength}) to dampen daylight sun shafts (${daySky.sunShaftStrength})`,
  );
});

test('3D Boost Rings & Hero Afterimages: emit 8-segment glowing 3D gate and holographic hero speed echoes', () => {
  const state = startNewRun(createInitialState(0, 'title', 'stride'));
  const flags = {
    winterTheme: false,
    christmasTheme: false,
    neonTheme: false,
    plasticTheme: false,
    nightFactor: 0.1,
  };

  const baseBatch = new VoxelSceneBatch();
  buildScene3D(baseBatch, state, BIOMES[0], flags);
  const baseBoxes = baseBatch.boxCount;

  // Add a 3D Boost Ring pickup + 2 active Hero Afterimage Speed Echoes
  state.pickups.push({
    id: 9901,
    kind: 'boostRing',
    x: state.player.x + 80,
    y: GROUND_Y - 56,
    width: 22,
    height: 28,
    bobOffset: 0,
    collected: false,
  });
  state.afterimages[0].active = true;
  state.afterimages[0].x = state.player.x - 14;
  state.afterimages[0].y = GROUND_Y;
  state.afterimages[0].life = 0.2;
  state.afterimages[0].maxLife = 0.24;
  state.afterimages[0].color = '#68F0FF';

  const richBatch = new VoxelSceneBatch();
  buildScene3D(richBatch, state, BIOMES[0], flags);
  // Boost Ring emits 9 boxes (8 ring segments + 1 core) and Afterimage emits 3 boxes = +12 boxes
  assert.ok(
    richBatch.boxCount >= baseBoxes + 12,
    `Expected 3D Boost Ring + Afterimage to add >= 12 boxes (base=${baseBoxes}, rich=${richBatch.boxCount})`,
  );
});

