import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDamageToPlayer,
  buildRecordedGhost,
  checkAABB,
  computeDifficulty,
  createInitialState,
  extractHudSnapshot,
  getEffectiveHeroPerk,
  getPlayerHitbox,
  makeDateSeededRng,
  returnToTitle,
  selectRelic,
  spawnBoss,
  startChallengeRun,
  startGhostRun,
  startNewRun,
  startOdysseyStage,
  stepSimulation,
  tryAirDash,
} from './engine';
import {
  ACHIEVEMENTS_CATALOG,
  claimAchievementReward,
  createDefaultAchievementsState,
  evaluateAchievements,
} from './achievements';
import { BACKDROP_PATHS, resolveBackdropId } from './artAssets';
import { ChiptuneAudio, JUKEBOX_TRACKS } from './audio';
import {
  decodeChallengeCode,
  encodeChallengeCode,
  makeSeededRng as makeChallengeRng,
} from './challenge';
import {
  AIR_DASH_COOLDOWN,
  AIR_DASH_DURATION,
  ASTRO_GLIDE_MAX_FALL,
  BIOMES,
  BOSS_HIGH_SHOT_OFFSET,
  CHRONO_BOOMERANG_RETURN_AGE,
  COMBO_DURATION,
  GEYSER_MAX_UP_VY,
  GHOST_SAMPLE_INTERVAL,
  GOLEM_GROUND_SLAM_RADIUS,
  GROUND_SLAM_RADIUS,
  GROUND_Y,
  JUMP_VELOCITY,
  LEVEL_NAMES,
  NINJA_SMOKE_DASH_DURATION,
  OMEGA_BOSS_BONUS_COINS,
  OMEGA_BOSS_BONUS_POINTS,
  OMEGA_BOSS_HP,
  PLAYER_DUCK_HEIGHT,
  PLAYER_STAND_HEIGHT,
  PLAYER_X,
  SPRING_LAUNCH_VELOCITY,
  WIND_ACTIVE_SECONDS,
  WIND_TELEGRAPH_SECONDS,
  ZIP_RAIL_JUMP_VELOCITY,
} from './constants';
import {
  buildCustomSpriteSet,
  createDefaultCareerStats,
  createDefaultCustomConfig,
  EMOTE_OPTIONS,
  getNewlyUnlockedCosmetics,
  HAIR_OPTIONS,
  HERO_PERK_OPTIONS,
  isOptionUnlocked,
  OUTFIT_OPTIONS,
  recordCareerRun,
} from './creator';
import {
  applyRunToDailyMissions,
  claimDailyBonus,
  computeActiveRunBonus,
  generateDailyMissions,
  getStreakPerks,
  syncDailyStateForDate,
} from './daily';
import {
  decodeGhostCode,
  encodeGhostCode,
  getDailyGhostKey,
  getOdysseyGhostKey,
  loadAllGhostCodes,
  loadGhost,
  sampleGhostPlayback,
  saveGhostIfBetter,
} from './ghost';
import {
  computeStageStars,
  createDefaultOdysseyProgress,
  getOdysseyStage,
  getTotalOdysseyStars,
  isStageUnlocked,
  ODYSSEY_STAGES,
  recordOdysseyStageResult,
} from './odyssey';
import { getRelicDef, RELIC_CATALOG, rollRelicChoices } from './relics';
import { getRenderViewport } from './renderer';
import {
  addCoinsToBank,
  buyBooster,
  buyExtraGadgetSlot,
  buyHeroCharacter,
  buyKnightCharacter,
  buyOrEquipCape,
  buyOrEquipHat,
  buyOrEquipPet,
  buyOrEquipTrail,
  buyOrToggleGadget,
  buyUpgrade,
  consumeArmedBoosters,
  createDefaultShopState,
  getHeroPrice,
  getMaxGadgetSlots,
  GOLEM_PRICE,
  HERO_CATALOG,
  isHeroUnlocked,
  PET_CATALOG,
  recordLeaderboardRun,
  VOLT_PRICE,
} from './shop';
import type { GhostData, InputFrame } from './types';
import {
  CHRISTMAS_BIOME_PALETTE,
  computeNightFactor,
  createDefaultWeatherSettings,
  getEffectiveWeather,
  loadWeatherSettings,
  mapWmoCodeToWeather,
  NEON_BIOME_PALETTE,
  saveWeatherSettings,
} from './weather';

const IDLE_INPUT: InputFrame = {
  jumpHeld: false,
  jumpJustPressed: false,
  jumpJustReleased: false,
  duckHeld: false,
  duckJustPressed: false,
};

function makeSeededRng(seed = 42): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

test('player survives the opening 2.4 seconds without input', () => {
  const rng = makeSeededRng(7);
  const state = startNewRun(createInitialState(0, 'title'));
  assert.equal(state.phase, 'playing');

  for (let i = 0; i < 144; i++) {
    stepSimulation(state, 1 / 60, IDLE_INPUT, rng);
  }

  assert.equal(state.phase, 'playing');
  assert.equal(state.player.hp, 3);
  assert.ok(state.distance > 20, 'runner should advance distance');
  assert.ok(state.score > 200, 'score should accumulate with distance');
});

test('jump, variable jump cut, and double jump work cleanly', () => {
  const rng = makeSeededRng(11);
  const state = startNewRun(createInitialState(0, 'title'));

  // Jump takeoff
  stepSimulation(
    state,
    1 / 60,
    { ...IDLE_INPUT, jumpHeld: true, jumpJustPressed: true },
    rng,
  );
  assert.equal(state.player.onGround, false);
  assert.equal(state.player.jumpsRemaining, 1);
  assert.ok(state.player.vy < -250);

  // Release jump early -> variable jump cut halves upward velocity
  const vyBeforeCut = state.player.vy;
  stepSimulation(
    state,
    1 / 60,
    { ...IDLE_INPUT, jumpJustReleased: true },
    rng,
  );
  assert.ok(state.player.vy > vyBeforeCut * 0.6, 'early release cuts upward velocity');

  // Double jump mid-air
  stepSimulation(
    state,
    1 / 60,
    { ...IDLE_INPUT, jumpHeld: true, jumpJustPressed: true },
    rng,
  );
  assert.equal(state.player.jumpsRemaining, 0);
  assert.ok(state.player.vy < -220, 'double jump launches upward');
});

test('jump buffering fires immediately upon landing', () => {
  const rng = makeSeededRng(19);
  const state = startNewRun(createInitialState(0, 'title'));

  // Position player slightly above ground, descending with 0 jumps left
  state.player.y = GROUND_Y - 5;
  state.player.onGround = false;
  state.player.coyoteTimer = 0;
  state.player.jumpsRemaining = 0;
  state.player.vy = 240;

  // Press jump just before touching ground
  stepSimulation(
    state,
    1 / 60,
    { ...IDLE_INPUT, jumpHeld: true, jumpJustPressed: true },
    rng,
  );
  // Next frame lands & consumes buffered jump
  stepSimulation(state, 1 / 60, { ...IDLE_INPUT, jumpHeld: true }, rng);
  stepSimulation(state, 1 / 60, { ...IDLE_INPUT, jumpHeld: true }, rng);

  assert.ok(state.player.vy < -150, 'buffered jump should fire automatically on touchdown');
});

test('ducking shrinks player hitbox height and fast-fall accelerates descent', () => {
  const rng = makeSeededRng(23);
  const state = startNewRun(createInitialState(0, 'title'));
  const standingBox = getPlayerHitbox(state.player);
  assert.equal(state.player.height, PLAYER_STAND_HEIGHT);

  stepSimulation(state, 1 / 60, { ...IDLE_INPUT, duckHeld: true, duckJustPressed: true }, rng);
  const duckingBox = getPlayerHitbox(state.player);
  assert.equal(state.player.isDucking, true);
  assert.equal(state.player.height, PLAYER_DUCK_HEIGHT);
  assert.ok(duckingBox.height < standingBox.height, 'ducking hitbox must be shorter');

  // Air fast-fall check
  const stateA = startNewRun(createInitialState(0, 'title'));
  const stateB = startNewRun(createInitialState(0, 'title'));
  stateA.player.y = GROUND_Y - 80;
  stateA.player.onGround = false;
  stateB.player.y = GROUND_Y - 80;
  stateB.player.onGround = false;

  stepSimulation(stateA, 0.05, IDLE_INPUT, rng);
  stepSimulation(stateB, 0.05, { ...IDLE_INPUT, duckHeld: true }, rng);
  assert.ok(stateB.player.vy > stateA.player.vy, 'holding duck in mid-air accelerates downward velocity');
});

test('stomping a hopper grants bonus score, bounce, and KO topple without hurting player', () => {
  const rng = makeSeededRng(31);
  const state = startNewRun(createInitialState(0, 'title'));
  state.hazardCooldown = 99;

  // Place hopper directly beneath falling player
  state.hazards.push({
    id: 99,
    kind: 'hopper',
    x: state.player.x,
    y: GROUND_Y - 16,
    width: 18,
    height: 16,
    baseY: GROUND_Y - 16,
    vx: 0,
    vy: 0,
    phaseTimer: 10,
    telegraphTimer: 0,
    telegraphSounded: true,
    isActive: false,
    stomped: false,
    koTimer: 0,
    koVx: 0,
    koVy: 0,
    hitFlash: 0,
  });

  state.player.y = GROUND_Y - 17;
  state.player.onGround = false;
  state.player.vy = 180;

  stepSimulation(state, 1 / 60, IDLE_INPUT, rng);
  stepSimulation(state, 1 / 60, IDLE_INPUT, rng);

  assert.equal(state.player.hp, 3, 'player should take no damage on stomp');
  assert.equal(state.stomps, 1);
  assert.ok(state.bonusScore >= 150, 'stomp should award bonus score');
  assert.ok(state.player.vy < -200, 'player should bounce up after stomp');
  assert.equal(state.hazards[0].stomped, true, 'enemy enters KO topple rather than disappearing');
});

test('shield absorbs a hit and loss is reachable at 0 HP leading to gameover', () => {
  const rng = makeSeededRng(41);
  const state = startNewRun(createInitialState(0, 'title'));
  state.player.shieldActive = true;

  // First hit consumed by shield
  const hurt1 = applyDamageToPlayer(state, rng);
  assert.equal(hurt1, false);
  assert.equal(state.player.shieldActive, false);
  assert.equal(state.player.hp, 3);

  // Deplete all 3 hearts cleanly
  for (let hit = 0; hit < 3; hit++) {
    state.player.invulnTimer = 0;
    state.hitstopTimer = 0;
    const damaged = applyDamageToPlayer(state, rng);
    assert.equal(damaged, true);
  }

  assert.equal(state.player.hp, 0);
  assert.equal(state.player.koActive, true);

  // Advance past hitstop + 0.55s KO beat -> gameover with immutable snapshot
  for (let i = 0; i < 60; i++) {
    stepSimulation(state, 1 / 60, IDLE_INPUT, rng);
  }

  assert.equal(state.phase, 'gameover');
  assert.ok(state.finalRun !== null);
  assert.equal(state.finalRun.score, Math.round(state.score));
});

test('difficulty ramps speed, unlocks enemy archetypes, and transitions biomes', () => {
  const early = computeDifficulty(1, 20);
  const mid = computeDifficulty(20, 450);
  const late = computeDifficulty(80, 1300);

  assert.ok(mid.speed > early.speed);
  assert.ok(late.speed > mid.speed);
  assert.equal(early.allowSwooper, false);
  assert.equal(mid.allowSwooper, true);
  assert.equal(mid.allowFlame, true);
  assert.equal(early.zoneIndex, 0);
  assert.equal(mid.zoneIndex, 1);
  assert.equal(late.zoneIndex, 3);
});

test('checkAABB detects overlaps accurately', () => {
  assert.equal(
    checkAABB({ x: 0, y: 0, width: 10, height: 10 }, { x: 9, y: 9, width: 10, height: 10 }),
    true,
  );
  assert.equal(
    checkAABB({ x: 0, y: 0, width: 10, height: 10 }, { x: 10, y: 0, width: 10, height: 10 }),
    false,
  );
});

test('finalRun.isNewBest is true when player beats previous best score during run', () => {
  const rng = makeSeededRng(55);
  const state = startNewRun(createInitialState(100, 'title'));

  // Run long enough to surpass bestScore of 100 (live bestScore updates during run)
  for (let i = 0; i < 120; i++) {
    stepSimulation(state, 1 / 60, IDLE_INPUT, rng);
  }
  assert.ok(state.score > 100, 'score should exceed starting best score');
  assert.equal(state.bestScore, state.score, 'live bestScore tracks current score');

  // Trigger KO and advance to gameover
  for (let hit = 0; hit < 3; hit++) {
    state.player.invulnTimer = 0;
    state.hitstopTimer = 0;
    applyDamageToPlayer(state, rng);
  }
  for (let i = 0; i < 60; i++) {
    stepSimulation(state, 1 / 60, IDLE_INPUT, rng);
  }

  assert.equal(state.phase, 'gameover');
  assert.ok(state.finalRun !== null);
  assert.equal(state.finalRun.isNewBest, true, 'isNewBest must reflect beating runStartBestScore');
});

test('selected character (lily) persists across startNewRun and returnToTitle', () => {
  const initial = createInitialState(0, 'title', 'lily');
  assert.equal(initial.characterId, 'lily');

  const playing = startNewRun(initial);
  assert.equal(playing.characterId, 'lily');

  const backToTitle = returnToTitle(playing);
  assert.equal(backToTitle.characterId, 'lily');
});

test('portrait and landscape viewports provide dedicated framing without clipping the runner', () => {
  const portrait = getRenderViewport('portrait');
  const landscape = getRenderViewport('landscape');

  assert.ok(portrait.height > portrait.width, 'portrait viewport must be vertical');
  assert.ok(landscape.width > landscape.height, 'landscape viewport must be horizontal');

  // Player sits cleanly inside portrait view with generous lookahead ahead
  const playerScreenX = PLAYER_X - portrait.cameraX;
  assert.ok(playerScreenX >= 24 && playerScreenX <= 80, 'player should be framed near left edge');
  assert.ok(portrait.width - playerScreenX >= 240, 'portrait view must keep >= 240px runway lookahead');

  // Ground sits above the bottom underground control deck in portrait mode
  const groundScreenY = GROUND_Y + portrait.worldOffsetY;
  assert.ok(portrait.height - groundScreenY >= 140, 'portrait mode must leave underground space for touch deck');
});

test('daily missions are deterministic per date and track run completion', () => {
  const m1 = generateDailyMissions('2026-11-19');
  const m2 = generateDailyMissions('2026-11-19');
  assert.equal(m1.length, 3);
  assert.deepEqual(m1, m2, 'same calendar date must generate identical missions');

  const day1 = claimDailyBonus(syncDailyStateForDate(null, '2026-11-19'));
  const { next: afterRun, newlyCompleted } = applyRunToDailyMissions(day1, {
    score: 9999,
    distance: 2000,
    coins: 100,
    stomps: 20,
    zoneIndex: 3,
  });
  assert.equal(newlyCompleted.length, 3, 'big run should complete all 3 daily missions');
  assert.equal(afterRun.missions.every((m) => m.completed), true);
  assert.ok(computeActiveRunBonus(afterRun).startingScoreBonus > 1000, 'all-clear bonus applies');
});

test('daily play streak increments on consecutive days, resets on gaps, and grants run perks', () => {
  const day1 = claimDailyBonus(syncDailyStateForDate(null, '2026-11-19'));
  assert.equal(day1.streakDays, 1);

  const day2 = claimDailyBonus(syncDailyStateForDate(day1, '2026-11-20'));
  assert.equal(day2.streakDays, 2);

  const day3 = claimDailyBonus(syncDailyStateForDate(day2, '2026-11-21'));
  assert.equal(day3.streakDays, 3);
  const perksDay3 = getStreakPerks(day3.streakDays);
  assert.equal(perksDay3.startWithShield, true, 'Day 3+ streak grants starting Star Shield');

  const perksDay5 = getStreakPerks(5);
  assert.ok(perksDay5.startMagnetSeconds >= 4, 'Day 5+ streak grants starting Coin Magnet');

  // Missing a day resets streak back to Day 1
  const afterGap = syncDailyStateForDate(day3, '2026-11-24');
  assert.equal(afterGap.streakDays, 1);

  // startNewRun applies daily bonus perks directly to the run state
  const boosted = startNewRun(createInitialState(0, 'title'), perksDay5);
  assert.equal(boosted.bonusScore, perksDay5.startingScoreBonus);
  assert.equal(boosted.player.shieldActive, true);
  assert.equal(boosted.player.magnetTimer, perksDay5.startMagnetSeconds);
});

test('v2 Pixel Knight starts with 4 max hearts and Slow-Mo slows scroll speed', () => {
  const rng = makeSeededRng(77);
  const knightState = startNewRun(createInitialState(0, 'title', 'knight'));
  assert.equal(knightState.player.maxHp, 4);
  assert.equal(knightState.player.hp, 4);

  stepSimulation(knightState, 1 / 60, IDLE_INPUT, rng);
  const normalSpeed = knightState.speed;

  knightState.player.slowMoTimer = 4.5;
  stepSimulation(knightState, 1 / 60, IDLE_INPUT, rng);
  assert.ok(
    knightState.speed < normalSpeed && knightState.speed > normalSpeed * 0.75,
    'Slow-Mo should ease smoothly on the first frame instead of snapping instantaneously',
  );
  for (let i = 0; i < 14; i++) {
    stepSimulation(knightState, 1 / 60, IDLE_INPUT, rng);
  }
  assert.ok(knightState.speed < normalSpeed * 0.75, 'Slow-Mo must reduce world speed smoothly');
});

test('v2 Pixel Shop handles coin bank, Knight unlock, upgrades, trails, and Top-5 leaderboard', () => {
  let shop = createDefaultShopState();
  shop = addCoinsToBank(shop, 250);
  assert.equal(shop.coinsBank, 250);

  shop = buyKnightCharacter(shop);
  assert.equal(shop.unlockedCharacters.includes('knight'), true);
  assert.equal(shop.coinsBank, 150);

  shop = buyUpgrade(shop, 'magnetLevel');
  assert.equal(shop.upgrades.magnetLevel, 1);
  assert.equal(shop.coinsBank, 110);

  shop = buyOrEquipTrail(shop, 'rainbow');
  assert.equal(shop.activeTrail, 'rainbow');
  assert.equal(shop.coinsBank, 50);

  for (const s of [300, 1200, 800, 2500, 100, 1900]) {
    shop = recordLeaderboardRun(shop, {
      score: s,
      distance: 100,
      characterId: 'lily',
      dateKey: '2026-11-20',
    });
  }
  assert.equal(shop.leaderboard.length, 5);
  assert.equal(shop.leaderboard[0].score, 2500);
  assert.equal(shop.leaderboard[4].score, 300);
});

test('v2 Hero Creator builds Male/Female sprites and unlocks cosmetics via career missions', () => {
  const cfg = { ...createDefaultCustomConfig(), name: 'LUNA', gender: 'female' as const };
  const sprite = buildCustomSpriteSet(cfg);
  assert.equal(sprite.name, 'LUNA');
  assert.equal(sprite.id, 'custom');

  const stats0 = createDefaultCareerStats();
  const crownGold = HAIR_OPTIONS.find((h) => h.id === 'royal-gold')!;
  assert.equal(isOptionUnlocked(crownGold, stats0), false, 'Crown Gold starts locked');

  const stats1 = recordCareerRun(
    stats0,
    { score: 3000, distance: 1600, coins: 80, stomps: 12, zoneIndex: 3 },
    3,
  );
  const unlocked = getNewlyUnlockedCosmetics(stats0, stats1);
  assert.equal(unlocked.length, 6, 'completing all career goals unlocks all 6 mission cosmetics');
  assert.equal(isOptionUnlocked(crownGold, stats1), true);
});

test('v2.1 Winter Theme and Live Weather Sync map WMO codes and resolve effective weather', () => {
  assert.equal(mapWmoCodeToWeather(0), 'clear');
  assert.equal(mapWmoCodeToWeather(45), 'fog');
  assert.equal(mapWmoCodeToWeather(63), 'rain');
  assert.equal(mapWmoCodeToWeather(73), 'snow');
  assert.equal(mapWmoCodeToWeather(95), 'storm');

  const base = createDefaultWeatherSettings();
  assert.equal(getEffectiveWeather(base), null, 'classic biome auto uses biome default');

  const winter = { ...base, theme: 'winter' as const };
  assert.equal(getEffectiveWeather(winter), 'snow', 'winter theme defaults to snow');

  const liveRain = { ...winter, source: 'live' as const, liveWeather: 'rain' as const };
  assert.equal(getEffectiveWeather(liveRain), 'rain', 'live sync overrides winter default');

  const manualStorm = { ...liveRain, source: 'manual' as const, manualWeather: 'storm' as const };
  assert.equal(getEffectiveWeather(manualStorm), 'storm', 'manual weather takes precedence');

  // Day/Night cycle checks (30s full cycle -> 15s half-period)
  assert.equal(computeNightFactor({ ...base, timeOfDay: 'day' }, 15), 0);
  assert.equal(computeNightFactor({ ...base, timeOfDay: 'night' }, 0), 1);
  assert.equal(computeNightFactor({ ...liveRain, liveIsDay: false }, 0), 1, 'live night sync');
  assert.equal(computeNightFactor({ ...liveRain, liveIsDay: true }, 15), 0, 'live day sync');
  assert.ok(computeNightFactor(base, 0) < 0.01, 'auto cycle starts at bright day');
  assert.ok(computeNightFactor(base, 15) > 0.99, 'auto cycle reaches full night at 15s half-period');
});

test('v2.3 Level system advances every 3 Day/Night cycles (90s), awards bonus, and loops landscapes', () => {
  const rng = makeSeededRng(101);
  const st = startNewRun(createInitialState(0, 'title'));
  assert.equal(st.level, 1);
  assert.equal(st.dayCycleCount, 0);

  // Advance just before 3 cycles (89.5s) -> still Level 1, cycle 2
  st.runTime = 89.5;
  stepSimulation(st, 1 / 60, IDLE_INPUT, rng);
  assert.equal(st.dayCycleCount, 2);
  assert.equal(st.level, 1);

  // Cross 3 cycles (90s) -> spawns Mini-Boss #1 (Iron Beetle); defeating it advances to Level 2!
  const bonusBefore = st.bonusScore;
  st.runTime = 90.05;
  stepSimulation(st, 1 / 60, IDLE_INPUT, rng);
  assert.equal(st.dayCycleCount, 3);
  assert.ok(st.boss, 'crossing 90s spawns a Mini-Boss');
  assert.equal(st.boss?.kind, 'beetle');

  // Defeat Boss #1 by stomping from above with Turbo Dash
  st.boss!.hp = 1;
  st.boss!.x = st.player.x;
  st.boss!.y = st.player.y - 16;
  st.player.turboDashTimer = 2;
  stepSimulation(st, 1 / 60, IDLE_INPUT, rng);
  assert.equal(st.boss, null, 'boss clears after KO');
  assert.equal(st.bossesDefeated, 1);
  assert.equal(st.level, 2, 'defeating Boss #1 advances to Level 2');
  assert.ok(st.bonusScore >= bonusBefore + 750, 'boss KO + level up awards bonus points');
  assert.ok(st.levelBannerTimer > 2, 'level up shows banner');

  // New run resets cleanly back to Level 1
  const reset = startNewRun(st);
  assert.equal(reset.level, 1);
  assert.equal(reset.dayCycleCount, 0);
  assert.equal(reset.boss, null);
});

test('v2.4 Shop 2.0 handles Wardrobe, 2-slot + unlockable 3rd Gadget slot, and consumable Boosters', () => {
  let shop = addCoinsToBank(createDefaultShopState(), 2500);

  // Wardrobe hats & capes
  shop = buyOrEquipHat(shop, 'crown');
  assert.equal(shop.activeHat, 'crown');
  shop = buyOrEquipCape(shop, 'jetpack');
  assert.equal(shop.activeCape, 'jetpack');

  // 2 gadget slots by default
  assert.equal(getMaxGadgetSlots(shop), 2);
  shop = buyOrToggleGadget(shop, 'springBoots');
  shop = buyOrToggleGadget(shop, 'secondWind');
  shop = buyOrToggleGadget(shop, 'megaMagnet'); // bought, stays unequipped at 2/2 cap
  assert.equal(shop.equippedGadgets.length, 2);

  // Unlock 3rd extra gadget slot (500C) and equip 3rd gadget
  shop = buyExtraGadgetSlot(shop);
  assert.equal(getMaxGadgetSlots(shop), 3);
  shop = buyOrToggleGadget(shop, 'megaMagnet');
  assert.equal(shop.equippedGadgets.length, 3);

  // Buy & consume pre-run boosters
  shop = buyBooster(shop, 'headStart');
  assert.equal(shop.boosters.headStart, 1);
  assert.equal(shop.armedBoosters.includes('headStart'), true);
  const { nextShop, consumed } = consumeArmedBoosters(shop);
  assert.deepEqual(consumed, ['headStart']);
  assert.equal(nextShop.boosters.headStart, 0);
  assert.equal(nextShop.armedBoosters.length, 0);
});

test('v2.4 Gadgets & Turbo Dash grant Triple Jump, Second Wind revive, and invincible hazard smash', () => {
  const rng = makeSeededRng(204);
  const st = startNewRun(createInitialState(0, 'title'), {
    gadgets: ['springBoots', 'secondWind'],
    startTurboDashSeconds: 4,
  });

  // Spring Boots grants 3 jumps
  assert.equal(st.player.maxJumps, 3);
  assert.equal(st.player.turboDashTimer, 4);

  // Turbo Dash smashes hazards while invincible without hurting player
  st.hazards.push({
    id: 999,
    kind: 'spike',
    x: st.player.x,
    y: st.player.y - 14,
    width: 16,
    height: 14,
    baseY: st.player.y - 14,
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
  });
  const hpBefore = st.player.hp;
  stepSimulation(st, 1 / 60, IDLE_INPUT, rng);
  assert.equal(st.player.hp, hpBefore, 'Turbo Dash must protect from spikes');
  assert.equal(st.hazards.length, 0, 'Turbo Dash must smash the hazard');

  // Second Wind revives player once when hitting 0 HP
  st.player.turboDashTimer = 0;
  st.player.invulnTimer = 0;
  st.player.hp = 1;
  applyDamageToPlayer(st, rng);
  assert.equal(st.player.koActive, false, 'Second Wind prevents KO');
  assert.equal(st.player.hp, 2, 'Second Wind restores 2 HP');
  assert.equal(st.player.secondWindUsed, true);
});

test('v3.0 Boss Rush spawns back-to-back Mini-Bosses and awards +25 coins + Heart/Shield drop on KO', () => {
  const rng = makeSeededRng(301);
  const st = startNewRun(createInitialState(0, 'title'), { gameMode: 'bossRush' });
  assert.equal(st.gameMode, 'bossRush');

  // Step 4 seconds -> Boss #1 (Iron Beetle) spawns
  for (let i = 0; i < 240; i++) {
    stepSimulation(st, 1 / 60, IDLE_INPUT, rng);
  }
  assert.ok(st.boss, 'Boss Rush spawns first boss after cooldown');
  assert.equal(st.boss?.name, 'IRON BEETLE');

  // Stomp Boss #1 from above to deal final hit
  st.boss!.hp = 1;
  st.boss!.x = st.player.x;
  st.boss!.y = st.player.y - 14;
  st.player.y = st.boss!.y + 2;
  st.player.vy = 180;
  st.player.onGround = false;
  const coinsBefore = st.coins;
  stepSimulation(st, 1 / 60, IDLE_INPUT, rng);
  assert.equal(st.boss, null);
  assert.equal(st.bossesDefeated, 1);
  assert.equal(st.coins, coinsBefore + 25, 'Boss KO awards +25 coins');
  assert.ok(
    st.player.shieldActive || st.pickups.some((pk) => pk.kind === 'heart' || pk.kind === 'shield'),
    'Boss KO grants or drops Heart/Shield pickup',
  );
});

test('v3.0 Game Modes (Daily Seed determinism, Hardcore 1 HP/1.25x) & Pet Companions work properly', () => {
  // Daily Seed determinism
  const rngA = makeDateSeededRng('2026-11-24');
  const rngB = makeDateSeededRng('2026-11-24');
  for (let i = 0; i < 10; i++) {
    assert.equal(rngA(), rngB(), 'same date key must produce identical sequence');
  }

  // Hardcore mode: 1 HP & 1.25x speed
  const endless = startNewRun(createInitialState(0, 'title'), { gameMode: 'endless' });
  const hardcore = startNewRun(createInitialState(0, 'title'), { gameMode: 'hardcore' });
  assert.equal(hardcore.player.maxHp, 1);
  assert.equal(hardcore.player.hp, 1);
  stepSimulation(endless, 1 / 60, IDLE_INPUT, makeSeededRng(10));
  stepSimulation(hardcore, 1 / 60, IDLE_INPUT, makeSeededRng(10));
  assert.ok(hardcore.speed > endless.speed * 1.2, 'Hardcore runs 1.25x faster');

  // Pet Shop + Mini Dragon zap
  let shop = addCoinsToBank(createDefaultShopState(), 1000);
  shop = buyOrEquipPet(shop, 'dragon');
  assert.equal(shop.activePet, 'dragon');

  const dragonRun = startNewRun(createInitialState(0, 'title'), { petId: 'dragon' });
  dragonRun.petActionTimer = 0.01;
  dragonRun.hazards.push({
    id: 777,
    kind: 'spike',
    x: dragonRun.player.x + 60,
    y: GROUND_Y - 18,
    width: 14,
    height: 18,
    baseY: GROUND_Y - 18,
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
  stepSimulation(dragonRun, 1 / 60, IDLE_INPUT, makeSeededRng(11));
  assert.equal(dragonRun.hazards.length, 0, 'Mini Dragon zaps nearest visible hazard');
  assert.ok(dragonRun.bonusScore >= 75, 'Mini Dragon zap awards +75 bonus');
});

test('v3.0 Trophy Room unlocks achievements and pays claimable coin rewards once', () => {
  let shop = addCoinsToBank(createDefaultShopState(), 2000);
  shop = buyOrEquipHat(shop, 'crown');
  shop = buyOrEquipCape(shop, 'wings');
  shop = buyOrEquipPet(shop, 'fox');
  shop = buyExtraGadgetSlot(shop);

  const initial = createDefaultAchievementsState();
  const { next: afterRun, newlyUnlocked } = evaluateAchievements(initial, shop, {
    score: 12000,
    distance: 3200,
    coins: 120,
    stomps: 35,
    level: 4,
    bossesDefeated: 1,
    isHardcore: true,
    isStormOrRain: true,
    isWinter: true,
  });

  assert.ok(newlyUnlocked.length >= 9, 'unlocks multiple achievements on milestone run');
  assert.ok(afterRun.unlockedIds.includes('first_boss'));
  assert.ok(afterRun.unlockedIds.includes('fashion_icon'));
  assert.ok(afterRun.unlockedIds.includes('pet_lover'));
  assert.ok(afterRun.unlockedIds.includes('gadget_master'));

  const claim1 = claimAchievementReward(afterRun, 'first_boss');
  assert.equal(claim1.rewardCoins, 80);
  assert.ok(claim1.next.claimedIds.includes('first_boss'));

  // Double-claiming yields 0 coins
  const claim2 = claimAchievementReward(claim1.next, 'first_boss');
  assert.equal(claim2.rewardCoins, 0);
});

test('v3.0 Run Card assigns COMMON, RARE, EPIC, and LEGENDARY trading card rarities', async () => {
  const { getCardRarity } = await import('./runCard');
  const base = {
    score: 500,
    bestScore: 500,
    distance: 80,
    coins: 10,
    stomps: 2,
    zoneName: 'SUNLIT HIGHLANDS',
    zoneIndex: 0,
    level: 1,
    bossesDefeated: 0,
    gameMode: 'endless' as const,
    isNewBest: false,
  };
  assert.equal(getCardRarity(base).rarity, 'COMMON');
  assert.equal(getCardRarity({ ...base, score: 1500, level: 2 }).rarity, 'RARE');
  assert.equal(getCardRarity({ ...base, score: 4500, bossesDefeated: 1 }).rarity, 'EPIC');
  assert.equal(getCardRarity({ ...base, score: 12000, bossesDefeated: 2 }).rarity, 'LEGENDARY');
});

test('v3.0.1 Run Card PNG helpers format filename, share text, and base64 payload', async () => {
  const { buildRunCardFilename, buildRunCardShareText, extractPngBase64 } = await import('./runCard');
  assert.equal(buildRunCardFilename(4280.9), 'pixel-stride-card-4280.png');
  assert.equal(buildRunCardFilename(-5), 'pixel-stride-card-0.png');
  assert.equal(extractPngBase64('data:image/png;base64,iVBORw0KGgo='), 'iVBORw0KGgo=');
  assert.equal(extractPngBase64('iVBORw0KGgo='), 'iVBORw0KGgo=');
  const text = buildRunCardShareText({
    score: 4280,
    bestScore: 5000,
    distance: 310,
    coins: 45,
    stomps: 8,
    zoneName: 'AMBER CANYON',
    zoneIndex: 1,
    level: 2,
    bossesDefeated: 1,
    gameMode: 'endless',
    isNewBest: false,
  });
  assert.ok(text.includes('4,280') || text.includes('4280'));
  assert.ok(text.includes('LV 2'));
  assert.ok(text.includes('310m'));
});

test('Native Android 17 config verifies FileProvider, permissions, Game Mode, Predictive Back, API 37 Gradle versioning, and SplashScreen', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const root = path.resolve(import.meta.dirname, '../..');
  const manifest = fs.readFileSync(path.join(root, 'android-native/app/src/main/AndroidManifest.xml'), 'utf8');
  const filePaths = fs.readFileSync(path.join(root, 'android-native/app/src/main/res/xml/file_paths.xml'), 'utf8');
  const gradle = fs.readFileSync(path.join(root, 'android-native/app/build.gradle.kts'), 'utf8');
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as { version: string };

  assert.ok(manifest.includes('android:appCategory="game"'));
  assert.ok(manifest.includes('android:enableOnBackInvokedCallback="true"'));
  assert.ok(manifest.includes('android:usesCleartextTraffic="false"'));
  assert.ok(manifest.includes('androidx.core.content.FileProvider'));
  assert.ok(manifest.includes('android.permission.ACCESS_COARSE_LOCATION'));
  assert.ok(!manifest.includes('android.permission.ACCESS_FINE_LOCATION'));
  assert.ok(manifest.includes('android.hardware.location" android:required="false"'));
  assert.ok(manifest.includes('android.hardware.location.gps" android:required="false"'));
  assert.ok(manifest.includes('android:dataExtractionRules="@xml/data_extraction_rules"'));
  assert.ok(filePaths.includes('<cache-path'));

  assert.ok(gradle.includes('compileSdk = 37'));
  assert.ok(gradle.includes('minSdk = 35'));
  assert.ok(gradle.includes('targetSdk = 37'));
  assert.ok(gradle.includes('applicationId = "com.gabigtr123.pixelstride"'));
  assert.ok(gradle.includes(`versionName = "${pkg.version}"`), 'Android versionName must stay in sync with package.json version');
});

test('v4.2.5 Second Wind revive inside multi-hazard loop does not crash', () => {
  const rng = makeSeededRng(425);
  const st = startNewRun(createInitialState(0, 'title'), {
    gadgets: ['secondWind'],
  });
  st.player.hp = 1;
  st.player.invulnTimer = 0;

  // Populate 4 hazards near player so Second Wind .filter() shrinks state.hazards mid-loop
  for (let i = 0; i < 4; i++) {
    st.hazards.push({
      id: 900 + i,
      kind: 'spike',
      x: st.player.x + i * 10,
      y: st.player.y - 14,
      width: 16,
      height: 14,
      baseY: st.player.y - 14,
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
    });
  }

  assert.doesNotThrow(() => {
    stepSimulation(st, 1 / 60, IDLE_INPUT, rng);
  });
  assert.equal(st.player.secondWindUsed, true);
  assert.equal(st.player.hp, 2);
  assert.equal(st.player.koActive, false);
});

test('v4.2.5 simultaneous multi-enemy stomp stomps both without damaging player', () => {
  const rng = makeSeededRng(426);
  const st = startNewRun(createInitialState(0, 'title'));
  const startHp = st.player.hp;
  const enemyY = st.player.y - 16;

  // Two overlapping hoppers right beneath the falling player
  for (let i = 0; i < 2; i++) {
    st.hazards.push({
      id: 950 + i,
      kind: 'hopper',
      x: st.player.x + i * 2,
      y: enemyY,
      width: 18,
      height: 16,
      baseY: enemyY,
      vx: 0,
      vy: 0,
      phaseTimer: 1,
      telegraphTimer: 0,
      telegraphSounded: false,
      isActive: false,
      stomped: false,
      koTimer: 0,
      koVx: 0,
      koVy: 0,
      hitFlash: 0,
    });
  }
  st.player.y = enemyY + 4;
  st.player.vy = 180;
  st.player.onGround = false;

  stepSimulation(st, 1 / 60, IDLE_INPUT, rng);
  assert.equal(st.player.hp, startHp, 'second overlapping enemy must not damage player during same-frame stomp');
  assert.equal(st.stomps, 2, 'both enemies should be stomped cleanly');
});

test('v4.2.5 swooper in warning telegraph does not deal invisible damage', () => {
  const rng = makeSeededRng(427);
  const st = startNewRun(createInitialState(0, 'title'));
  const startHp = st.player.hp;

  st.hazards.push({
    id: 980,
    kind: 'swooper',
    x: st.player.x,
    y: st.player.y - 18,
    width: 20,
    height: 14,
    baseY: st.player.y - 18,
    vx: -48,
    vy: 0,
    phaseTimer: 0,
    telegraphTimer: 0.25,
    telegraphSounded: false,
    isActive: true,
    stomped: false,
    koTimer: 0,
    koVx: 0,
    koVy: 0,
    hitFlash: 0,
  });

  stepSimulation(st, 1 / 60, IDLE_INPUT, rng);
  assert.equal(st.player.hp, startHp, 'telegraphing swooper must not deal invisible damage');
});

test('v4.2.5 corrupt NaN localStorage data is safely sanitized by shop and daily loaders', async () => {
  const { loadShopState, SHOP_STORAGE_KEY } = await import('./shop');
  const { loadDailyProgress, DAILY_STORAGE_KEY } = await import('./daily');

  const store = new Map<string, string>();
  const origWindow = globalThis.window;
  (globalThis as unknown as { window: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
    },
  };

  try {
    store.set(
      SHOP_STORAGE_KEY,
      JSON.stringify({
        coinsBank: 'corrupt',
        activeTrail: 'rainbow',
        unlockedTrails: ['classic'],
        boosters: { headStart: null, shieldPack: -5, doublePotion: 'bad' },
        upgrades: { magnetLevel: 99, coinValueLevel: -2, powerupFreqLevel: 'nan' },
      }),
    );
    const shop = loadShopState();
    assert.equal(shop.coinsBank, 0);
    assert.equal(shop.activeTrail, 'classic', 'unowned trail must fall back to classic');
    assert.equal(shop.boosters.headStart, 0);
    assert.equal(shop.boosters.shieldPack, 0);
    assert.equal(shop.upgrades.magnetLevel, 3);
    assert.equal(shop.upgrades.coinValueLevel, 0);

    store.set(
      DAILY_STORAGE_KEY,
      JSON.stringify({
        dateKey: '2026-11-27',
        streakDays: 'bad',
        claimedToday: false,
        lastActiveDate: '2026-11-27',
        missions: [
          { id: '2026-11-27-coins', kind: 'coins', title: 'Bad', target: 0, progress: -10, rewardPoints: 'x', completed: false },
        ],
      }),
    );
    const daily = loadDailyProgress('2026-11-27');
    assert.equal(daily.streakDays, 1);
    assert.ok(daily.missions[0].target >= 1);
    assert.equal(daily.missions[0].progress, 0);
    assert.equal(daily.missions[0].rewardPoints, 0);
  } finally {
    (globalThis as unknown as { window: unknown }).window = origWindow;
  }
});

test('v4.2.5 score, bestScore, and finalRun.bestScore stay exact integers under 2x/Hardcore/Owl multipliers', () => {
  const rng = makeSeededRng(428);
  const st = startNewRun(createInitialState(0, 'title'), {
    gameMode: 'hardcore',
    petId: 'owl',
    startDoubleScoreSeconds: 5,
  });

  // Run several frames so fractional distDelta accumulates in bonusScore
  for (let i = 0; i < 45; i++) {
    stepSimulation(st, 1 / 60, IDLE_INPUT, rng);
  }
  assert.ok(Number.isInteger(st.score), `state.score must be integer, got ${st.score}`);
  assert.ok(Number.isInteger(st.bestScore), `state.bestScore must be integer, got ${st.bestScore}`);

  // Trigger KO -> gameover snapshot
  st.player.hp = 1;
  st.player.invulnTimer = 0;
  applyDamageToPlayer(st, rng);
  for (let i = 0; i < 60 && st.phase !== 'gameover'; i++) {
    stepSimulation(st, 1 / 60, IDLE_INPUT, rng);
  }
  assert.equal(st.phase, 'gameover');
  assert.ok(st.finalRun);
  assert.ok(Number.isInteger(st.finalRun!.score), `finalRun.score must be integer, got ${st.finalRun!.score}`);
  assert.ok(Number.isInteger(st.finalRun!.bestScore), `finalRun.bestScore must be integer, got ${st.finalRun!.bestScore}`);
});

test('v4.2.6 aspect-adaptive getRenderViewport avoids cropping across portrait, landscape, and 4:3 screens', async () => {
  const { getRenderViewport } = await import('./renderer');

  // Tall mobile portrait (390x844 -> ratio ~2.16)
  const tallPort = getRenderViewport('portrait', 390, 844);
  assert.equal(tallPort.width, 300);
  assert.ok(tallPort.height >= 640 && tallPort.height <= 680, `tall portrait height should adapt (~649), got ${tallPort.height}`);
  assert.ok(tallPort.worldOffsetY >= 88 && tallPort.worldOffsetY <= 180);

  // Ultra-wide mobile landscape (844x390 -> ratio ~2.16)
  const wideLand = getRenderViewport('landscape', 844, 390);
  assert.equal(wideLand.height, 270);
  assert.ok(wideLand.width >= 575 && wideLand.width <= 600, `wide landscape width should adapt (~584), got ${wideLand.width}`);

  // 4:3 tablet landscape (1024x768 -> ratio 1.333) — must keep width >= 360 so Boss targetX (282..318) stays in-bounds!
  const tabletLand = getRenderViewport('landscape', 1024, 768);
  assert.equal(tabletLand.height, 270);
  assert.ok(tabletLand.width >= 360, `4:3 landscape width must be >= 360 so bosses never crop, got ${tabletLand.width}`);

  // Default fallback when screen dimensions are omitted
  const defLand = getRenderViewport('landscape');
  assert.equal(defLand.width, 480);
  assert.equal(defLand.height, 270);
});

test('3-phase Celeste/Mario jump arc applies apex hang-time, snappy fall, terminal velocity, and 60Hz/120Hz consistency', async () => {
  const { MAX_FALL_SPEED, MAX_FAST_FALL_SPEED, PLAYER_CEILING_MARGIN } = await import('./constants');

  // 1. Measure acceleration in Rise vs Apex vs Fall phases
  const measureDeltaVy = (startVy: number, jumpCutActive = false) => {
    const st = startNewRun(createInitialState(0, 'title'));
    st.player.y = GROUND_Y - 90;
    st.player.onGround = false;
    st.player.vy = startVy;
    st.player.jumpCutActive = jumpCutActive;
    stepSimulation(st, 1 / 60, IDLE_INPUT, makeSeededRng(101));
    return st.player.vy - startVy;
  };
  const riseAccel = measureDeltaVy(-200, false);
  const apexAccel = measureDeltaVy(0, false);
  const fallAccel = measureDeltaVy(140, false);
  const cutApexAccel = measureDeltaVy(0, true);

  assert.ok(apexAccel < riseAccel * 0.7, `apex gravity (${apexAccel}) must be gentler than rise (${riseAccel})`);
  assert.ok(fallAccel > riseAccel * 1.25, `fall gravity (${fallAccel}) must be snappier than rise (${riseAccel})`);
  assert.ok(cutApexAccel > apexAccel * 1.5, 'short-hop jumpCutActive must skip apex hang-time');

  // 2. Terminal velocity caps (normal fall and fast-fall)
  const fallSt = startNewRun(createInitialState(0, 'title'));
  fallSt.player.y = 40;
  fallSt.player.onGround = false;
  fallSt.player.vy = 480;
  stepSimulation(fallSt, 0.05, IDLE_INPUT, makeSeededRng(102));
  assert.ok(fallSt.player.vy <= MAX_FALL_SPEED + 0.001, `normal fall vy must cap at ${MAX_FALL_SPEED}, got ${fallSt.player.vy}`);

  const fastSt = startNewRun(createInitialState(0, 'title'));
  fastSt.player.y = 40;
  fastSt.player.onGround = false;
  fastSt.player.vy = 620;
  stepSimulation(fastSt, 0.05, { ...IDLE_INPUT, duckHeld: true }, makeSeededRng(103));
  assert.ok(fastSt.player.vy <= MAX_FAST_FALL_SPEED + 0.001, `fast-fall vy must cap at ${MAX_FAST_FALL_SPEED}, got ${fastSt.player.vy}`);

  // 3. 60Hz vs 120Hz jump peak parity (within 1px)
  const measurePeakHeight = (hz: number) => {
    const dt = 1 / hz;
    const rng = makeSeededRng(104);
    const st = startNewRun(createInitialState(0, 'title'));
    let minY = GROUND_Y;
    stepSimulation(st, dt, { ...IDLE_INPUT, jumpHeld: true, jumpJustPressed: true }, rng);
    minY = Math.min(minY, st.player.y);
    for (let i = 0; i < hz; i++) {
      stepSimulation(st, dt, { ...IDLE_INPUT, jumpHeld: true }, rng);
      minY = Math.min(minY, st.player.y);
      if (st.player.onGround) break;
    }
    return GROUND_Y - minY;
  };
  const peak60 = measurePeakHeight(60);
  const peak120 = measurePeakHeight(120);
  assert.ok(peak60 >= 52 && peak60 <= 58, `expected ~54px jump peak, got ${peak60.toFixed(2)}`);
  assert.ok(Math.abs(peak60 - peak120) <= 1.0, `60Hz (${peak60.toFixed(2)}) and 120Hz (${peak120.toFixed(2)}) peaks must match within 1px`);

  // 4. Ceiling clamp prevents triple-jump clipping off top edge
  const ceilSt = startNewRun(createInitialState(0, 'title'));
  ceilSt.player.y = ceilSt.player.height + PLAYER_CEILING_MARGIN + 2;
  ceilSt.player.vy = -350;
  ceilSt.player.onGround = false;
  for (let i = 0; i < 6; i++) {
    stepSimulation(ceilSt, 1 / 60, IDLE_INPUT, makeSeededRng(105));
  }
  assert.ok(
    ceilSt.player.y >= ceilSt.player.height + PLAYER_CEILING_MARGIN,
    `player feet y (${ceilSt.player.y}) must respect ceiling margin`,
  );
});

test('Physics Pt.2: Stomp High-Bounce, Air-Stomp Chain, Dynamic Landing Impact, and Turbo Speed Easing', () => {
  const makeHopper = (id: number, x: number, y: number) => ({
    id,
    kind: 'hopper' as const,
    x,
    y,
    width: 18,
    height: 16,
    baseY: y,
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
  });

  // 1. Holding Jump on stomp bounces higher than neutral stomp
  const runStomp = (jumpHeld: boolean) => {
    const st = startNewRun(createInitialState(0, 'title'));
    st.hazards.push(makeHopper(901, PLAYER_X + 2, GROUND_Y - 16));
    st.player.y = GROUND_Y - 17;
    st.player.vy = 180;
    st.player.onGround = false;
    stepSimulation(st, 1 / 60, { ...IDLE_INPUT, jumpHeld }, makeSeededRng(201));
    return st;
  };
  const neutralStomp = runStomp(false);
  const highStomp = runStomp(true);
  assert.ok(
    highStomp.player.vy < neutralStomp.player.vy - 40,
    `hold-jump stomp (${highStomp.player.vy}) must bounce higher than neutral (${neutralStomp.player.vy})`,
  );
  assert.equal(highStomp.player.airStompChain, 1);

  // 2. Second mid-air stomp increments airStompChain and awards higher chain bonus, then resets on land
  highStomp.hitstopTimer = 0;
  const bonusAfterFirst = highStomp.bonusScore;
  highStomp.hazards.push(makeHopper(902, PLAYER_X + 2, GROUND_Y - 56));
  highStomp.player.y = GROUND_Y - 57;
  highStomp.player.vy = 180;
  highStomp.player.onGround = false;
  stepSimulation(highStomp, 1 / 60, { ...IDLE_INPUT, jumpHeld: true }, makeSeededRng(202));
  assert.equal(highStomp.player.airStompChain, 2);
  assert.ok(highStomp.bonusScore - bonusAfterFirst > bonusAfterFirst, 'chained stomp should award escalated bonus');

  highStomp.hitstopTimer = 0;
  highStomp.hazards = [];
  highStomp.player.y = GROUND_Y - 2;
  highStomp.player.vy = 260;
  highStomp.player.onGround = false;
  stepSimulation(highStomp, 1 / 30, IDLE_INPUT, makeSeededRng(203));
  assert.equal(highStomp.player.onGround, true);
  assert.equal(highStomp.player.airStompChain, 0);

  // 3. Dynamic landing impact: fast-fall slam squashes harder & adds micro-shake vs soft hop
  const softLand = startNewRun(createInitialState(0, 'title'));
  softLand.player.y = GROUND_Y - 1;
  softLand.player.vy = 150;
  softLand.player.onGround = false;
  stepSimulation(softLand, 1 / 60, IDLE_INPUT, makeSeededRng(204));

  const hardLand = startNewRun(createInitialState(0, 'title'));
  hardLand.player.y = GROUND_Y - 2;
  hardLand.player.vy = 620;
  hardLand.player.onGround = false;
  stepSimulation(hardLand, 1 / 60, IDLE_INPUT, makeSeededRng(205));

  assert.ok(hardLand.player.scaleX > softLand.player.scaleX + 0.1, 'fast-fall slam must squash wider than soft hop');
  assert.ok(hardLand.shakeTrauma > softLand.shakeTrauma, 'fast-fall slam should trigger subtle landing micro-shake');

  // 4. Turbo Dash speed easing
  const turboSt = startNewRun(createInitialState(0, 'title'));
  stepSimulation(turboSt, 1 / 60, IDLE_INPUT, makeSeededRng(206));
  const baseSpd = turboSt.speed;
  turboSt.player.turboDashTimer = 4.0;
  stepSimulation(turboSt, 1 / 60, IDLE_INPUT, makeSeededRng(206));
  assert.ok(turboSt.speed > baseSpd && turboSt.speed < baseSpd * 1.35, 'Turbo Dash must ease smoothly on frame 1');
  for (let i = 0; i < 20; i++) {
    stepSimulation(turboSt, 1 / 60, IDLE_INPUT, makeSeededRng(206));
  }
  assert.ok(turboSt.speed > baseSpd * 1.38, 'Turbo Dash should converge smoothly near 1.45x');
});

test('Close Call / Near-Miss awards bonus once per hazard and Best Distance Flag celebrates record pass', () => {
  const makeHazard = (overrides: Partial<import('./types').HazardEntity>) => ({
    id: 950,
    kind: 'spike' as const,
    x: PLAYER_X + 4,
    y: GROUND_Y - 18,
    width: 14,
    height: 18,
    baseY: GROUND_Y - 18,
    vx: 0,
    vy: 0,
    phaseTimer: 1,
    telegraphTimer: 0,
    telegraphSounded: true,
    isActive: true,
    stomped: false,
    koTimer: 0,
    koVx: 0,
    koVy: 0,
    hitFlash: 0,
    ...overrides,
  });

  // 1. Close Jump Over a spike triggers Close Call once
  const base = createInitialState(0, 'title');
  base.bestDistance = 50;
  const st = startNewRun(base);
  const spikeTop = GROUND_Y - 18;
  st.hazards.push(makeHazard({ id: 951, kind: 'spike', y: spikeTop, baseY: spikeTop }));
  // Feet 6px above spike top (inside 16px margin, no collision)
  st.player.y = spikeTop - 4;
  st.player.vy = 0;
  st.player.onGround = false;
  const bonusBefore = st.bonusScore;
  stepSimulation(st, 1 / 60, IDLE_INPUT, makeSeededRng(301));
  assert.equal(st.closeCalls, 1, 'close jump over spike should trigger Close Call');
  assert.ok(st.bonusScore >= bonusBefore + 50, 'Close Call should award >= +50 bonus');
  assert.ok(st.combo >= 2, 'Close Call should bump combo');
  assert.equal(st.hazards[0].nearMissAwarded, true);

  // Next frame over same spike must NOT double-trigger
  stepSimulation(st, 1 / 60, IDLE_INPUT, makeSeededRng(301));
  assert.equal(st.closeCalls, 1, 'same hazard must not trigger Close Call twice');

  // 2. Close Duck Under a Swooper triggers Close Call
  const duckSt = startNewRun(createInitialState(0, 'title'));
  duckSt.player.onGround = true;
  duckSt.player.isDucking = true;
  duckSt.player.height = PLAYER_DUCK_HEIGHT;
  // Player head (y - duckHeight + 2) is at GROUND_Y - 11; swooper bottom sits 6px above head
  const swoopY = GROUND_Y - PLAYER_DUCK_HEIGHT - 14 - 4;
  duckSt.hazards.push(
    makeHazard({
      id: 952,
      kind: 'swooper',
      x: PLAYER_X + 2,
      y: swoopY,
      baseY: swoopY,
      width: 20,
      height: 14,
      vx: 0,
      phaseTimer: 0,
      telegraphTimer: 0,
    }),
  );
  stepSimulation(duckSt, 1 / 60, { ...IDLE_INPUT, duckHeld: true }, makeSeededRng(302));
  assert.equal(duckSt.closeCalls, 1, 'close duck under swooper should trigger Close Call');

  // 3. Inactive flame must NOT trigger Close Call
  const flameSt = startNewRun(createInitialState(0, 'title'));
  flameSt.hazards.push(
    makeHazard({
      id: 953,
      kind: 'flame',
      y: GROUND_Y - 14,
      baseY: GROUND_Y - 14,
      width: 16,
      height: 14,
      isActive: false,
      phaseTimer: 0.5,
    }),
  );
  flameSt.player.y = GROUND_Y - 20;
  flameSt.player.vy = 0;
  flameSt.player.onGround = false;
  stepSimulation(flameSt, 1 / 60, IDLE_INPUT, makeSeededRng(303));
  assert.equal(flameSt.closeCalls, 0, 'inactive flame must not trigger Close Call');

  // 4. Best Distance Flag celebrates passing runStartBestDistance
  const flagBase = createInitialState(0, 'title');
  flagBase.bestDistance = 50;
  const flagSt = startNewRun(flagBase);
  assert.equal(flagSt.runStartBestDistance, 50);
  assert.equal(flagSt.bestDistanceFlagPassed, false);
  flagSt.distance = 49.9;
  stepSimulation(flagSt, 0.05, IDLE_INPUT, makeSeededRng(304));
  assert.equal(flagSt.bestDistanceFlagPassed, true, 'passing runStartBestDistance must celebrate once');
  assert.ok(flagSt.bestDistance >= 50, 'bestDistance must update live');
});

test('Spring Pads launch player sky-high and Crumbling Platforms collapse after countdown', () => {
  // 1. Spring Pad launches player strongly upward with animation and restored mid-air jumps
  const spSt = startNewRun(createInitialState(0, 'title'));
  const platY = GROUND_Y - 44;
  spSt.platforms.push({
    id: 960,
    x: PLAYER_X - 10,
    y: platY,
    width: 56,
    height: 10,
    kind: 'spring',
  });
  spSt.player.y = platY - 2;
  spSt.player.vy = 160;
  spSt.player.onGround = false;
  spSt.player.jumpsRemaining = 0;

  stepSimulation(spSt, 1 / 60, IDLE_INPUT, makeSeededRng(401));
  assert.equal(spSt.player.onGround, false, 'Spring Pad should launch player into air');
  assert.ok(spSt.player.vy < -400, `Spring Pad should launch strongly upward, got ${spSt.player.vy}`);
  assert.equal(spSt.player.jumpsRemaining, spSt.player.maxJumps - 1, 'Spring Pad restores air jump');
  assert.ok((spSt.platforms[0].springAnimTimer ?? 0) > 0, 'Spring Pad activates bounce animation');

  // 2. Crumbling Platform supports landing, starts countdown, then collapses and falls away
  const crSt = startNewRun(createInitialState(0, 'title'));
  const crumbleY = GROUND_Y - 52;
  crSt.platforms.push({
    id: 961,
    x: PLAYER_X - 10,
    y: crumbleY,
    width: 240, // wide enough to stay under player across countdown
    height: 10,
    kind: 'crumbling',
  });
  crSt.player.y = crumbleY - 2;
  crSt.player.vy = 140;
  crSt.player.onGround = false;

  stepSimulation(crSt, 1 / 60, IDLE_INPUT, makeSeededRng(402));
  assert.equal(crSt.player.onPlatform, true, 'player initially lands on crumbling platform');
  assert.equal(crSt.platforms[0].crumbling, true, 'landing starts crumble countdown');
  assert.ok(!crSt.platforms[0].collapsed, 'platform does not collapse immediately');

  // Step past CRUMBLE_DELAY (0.42s) -> platform collapses and falls downward
  for (let i = 0; i < 30; i++) {
    stepSimulation(crSt, 1 / 60, IDLE_INPUT, makeSeededRng(402));
  }
  assert.equal(crSt.platforms[0].collapsed, true, 'crumbling platform collapses after delay');
  assert.ok(crSt.platforms[0].y > crumbleY, 'collapsed platform drops downward');
  assert.equal(crSt.player.onPlatform, false, 'collapsed platform no longer supports player');
});

test('Per-mode best scores track Endless, Hardcore, Daily, and Boss Rush independently', () => {
  const title = createInitialState(500, 'title');
  assert.equal(title.modeBestScores.endless, 500);
  assert.equal(title.modeBestScores.hardcore, 0);

  // Play a Hardcore run and earn score -> updates hardcore best without overwriting endless
  const hcRun = startNewRun(title, { gameMode: 'hardcore' });
  hcRun.bonusScore = 920;
  stepSimulation(hcRun, 1 / 60, IDLE_INPUT, makeSeededRng(501));
  assert.ok(hcRun.modeBestScores.hardcore >= 920, 'Hardcore mode best should update live');
  assert.equal(hcRun.modeBestScores.endless, 500, 'Endless best should remain intact');
  assert.ok(hcRun.bestScore >= 920, 'Global best should reflect highest mode best');

  // Return to title and start Boss Rush -> previous mode bests are preserved
  const backTitle = returnToTitle(hcRun);
  assert.ok(backTitle.modeBestScores.hardcore >= 920);
  assert.equal(backTitle.modeBestScores.endless, 500);
  assert.equal(backTitle.modeBestScores.bossRush, 0);

  const brRun = startNewRun(backTitle, { gameMode: 'bossRush' });
  brRun.bonusScore = 310;
  stepSimulation(brRun, 1 / 60, IDLE_INPUT, makeSeededRng(502));
  assert.ok(brRun.modeBestScores.bossRush >= 310);
  assert.ok(brRun.modeBestScores.hardcore >= 920, 'Hardcore best must persist across mode switches');
  assert.equal(brRun.modeBestScores.endless, 500);
});

test('Christmas seasonal theme resolves snow weather, Gift Box pickups (+3 coins), Frost Krampus boss, Rudolph pet, and Holiday Hero trophy', () => {
  // 1. Weather resolution & palette
  const wx = { ...createDefaultWeatherSettings(), theme: 'christmas' as const };
  assert.equal(getEffectiveWeather(wx), 'snow');
  assert.equal(CHRISTMAS_BIOME_PALETTE.weather, 'snow');

  // 2. Shop: buy Rudolph pet (420C) & Festive Lights holiday trail (140C)
  let shop = addCoinsToBank(createDefaultShopState(), 600);
  shop = buyOrEquipPet(shop, 'reindeer');
  assert.equal(shop.activePet, 'reindeer');
  assert.ok(shop.unlockedPets.includes('reindeer'));
  shop = buyOrEquipTrail(shop, 'holiday');
  assert.equal(shop.activeTrail, 'holiday');
  assert.ok(shop.unlockedTrails.includes('holiday'));
  assert.equal(shop.coinsBank, 40);

  // 3. Rudolph pet spawns a Holiday Gift Box and collecting it grants +3 coins & bonus score
  const st = startNewRun(createInitialState(0, 'title'), {
    christmasTheme: true,
    petId: 'reindeer',
    trailId: 'holiday',
  });
  st.petActionTimer = 0.01;
  const rng = makeSeededRng(2026);
  stepSimulation(st, 1 / 60, IDLE_INPUT, rng);
  const gift = st.pickups.find((pk) => pk.kind === 'gift');
  assert.ok(gift, 'Rudolph pet should spawn a Holiday Gift Box pickup');
  assert.equal(st.petActionTimer, 15, 'Rudolph cooldown should reset to 15s');

  // Move Gift Box directly onto player to verify collection rewards
  const coinsBefore = st.coins;
  const bonusBefore = st.bonusScore;
  gift.x = st.player.x;
  gift.y = st.player.y - 12;
  stepSimulation(st, 1 / 60, IDLE_INPUT, rng);
  assert.equal(st.coins, coinsBefore + 3, 'Holiday Gift Box must grant +3 coins');
  assert.ok(st.bonusScore >= bonusBefore + 75, 'Holiday Gift Box must grant >= +75 bonus score');

  // 4. Frost Krampus spawns first in Christmas theme with 5 HP and sets krampusDefeated on KO
  const boss = spawnBoss(st, 2);
  assert.equal(boss.kind, 'krampus');
  assert.equal(boss.name, 'FROST KRAMPUS');
  assert.equal(boss.maxHp, 5);
  // Stomp final HP of Frost Krampus
  boss.hp = 1;
  boss.phaseTimer = 0.1;
  boss.x = st.player.x;
  st.player.y = boss.baseY + 4;
  st.player.vy = 180;
  st.player.onGround = false;
  stepSimulation(st, 1 / 60, IDLE_INPUT, rng);
  assert.equal(st.boss, null, 'Frost Krampus should be defeated at 0 HP');
  assert.equal(st.krampusDefeated, true, 'krampusDefeated flag must be set');
  assert.ok(
    st.pickups.filter((pk) => pk.kind === 'gift').length >= 2,
    'Defeating Frost Krampus should drop 2 celebratory Holiday Gift Boxes',
  );

  // 5. Holiday Hero trophy unlocks & pays +150C reward
  const { next: achAfter, newlyUnlocked } = evaluateAchievements(
    createDefaultAchievementsState(),
    shop,
    {
      score: 1600,
      distance: 450,
      coins: 30,
      stomps: 4,
      level: 2,
      bossesDefeated: 1,
      isHardcore: false,
      isStormOrRain: false,
      isWinter: false,
      isChristmas: true,
      krampusDefeated: true,
    },
  );
  assert.ok(
    newlyUnlocked.some((a) => a.id === 'holiday_hero'),
    'HOLIDAY HERO achievement must unlock after Christmas run / Krampus KO',
  );
  const { rewardCoins } = claimAchievementReward(achAfter, 'holiday_hero');
  assert.equal(rewardCoins, 150);
});

test('v5.0 Parity Catch-Up: CYBER NEON SKYWAY biome, Level 5 CYBER SKYWAY, Shadow Ninja smoke dash, Astro Bot low-G glide, and v4.6 physics fixes', () => {
  // 1. 7th Biome & Level 5 (expanded to 10 biomes & 8 worlds in v6.0)
  assert.ok(BIOMES.length >= 7);
  assert.equal(BIOMES[6].name, 'CYBER NEON SKYWAY');
  assert.equal(BIOMES[6].skyTop, '#0A0820');
  assert.ok(LEVEL_NAMES.length >= 5);
  assert.equal(LEVEL_NAMES[4], 'CYBER SKYWAY');

  // 2. Shadow Ninja double-jump grants 0.45s invulnTimer + smokeDashTimer
  const ninjaState = startNewRun(createInitialState(0, 'title', 'ninja'));
  const rng = makeSeededRng(5001);
  stepSimulation(ninjaState, 1 / 60, { ...IDLE_INPUT, jumpJustPressed: true, jumpHeld: true }, rng);
  assert.equal(ninjaState.player.onGround, false);
  assert.equal(ninjaState.player.smokeDashTimer, 0);
  stepSimulation(ninjaState, 1 / 60, { ...IDLE_INPUT, jumpJustPressed: true, jumpHeld: true }, rng);
  assert.ok(
    ninjaState.player.invulnTimer >= NINJA_SMOKE_DASH_DURATION - 0.02,
    'Shadow Ninja double-jump must grant 0.45s invulnTimer',
  );
  assert.ok(
    ninjaState.player.smokeDashTimer >= NINJA_SMOKE_DASH_DURATION - 0.02,
    'Shadow Ninja double-jump must grant 0.45s smokeDashTimer',
  );

  // 3. Astro Bot holding jump while falling caps fall velocity <= 78 px/s (72 px/s)
  const astroState = startNewRun(createInitialState(0, 'title', 'astro'));
  astroState.player.onGround = false;
  astroState.player.y = 110;
  astroState.player.vy = 20;
  for (let i = 0; i < 30; i++) {
    stepSimulation(astroState, 1 / 60, { ...IDLE_INPUT, jumpHeld: true }, rng);
  }
  assert.ok(
    astroState.player.vy <= 78 && astroState.player.vy <= ASTRO_GLIDE_MAX_FALL + 0.01,
    `Astro Bot low-G glide must cap fall speed <= 78 px/s, got ${astroState.player.vy}`,
  );

  // 4. Non-finite dt guard (NaN / Infinity) leaves simulation state completely intact
  const prevDist = astroState.distance;
  const prevY = astroState.player.y;
  stepSimulation(astroState, Number.NaN, IDLE_INPUT, rng);
  stepSimulation(astroState, Number.POSITIVE_INFINITY, IDLE_INPUT, rng);
  assert.equal(astroState.distance, prevDist);
  assert.equal(astroState.player.y, prevY);

  // 5. Jump-from-duck height restoration + vy >= 0 ground landing guard
  const duckState = startNewRun(createInitialState(0, 'title', 'stride'));
  stepSimulation(duckState, 1 / 60, { ...IDLE_INPUT, duckHeld: true, duckJustPressed: true }, rng);
  assert.equal(duckState.player.isDucking, true);
  assert.equal(duckState.player.height, PLAYER_DUCK_HEIGHT);
  stepSimulation(duckState, 1 / 60, { ...IDLE_INPUT, jumpJustPressed: true, jumpHeld: true }, rng);
  assert.equal(duckState.player.isDucking, false);
  assert.equal(duckState.player.height, PLAYER_STAND_HEIGHT);
  assert.equal(duckState.player.onGround, false, 'Jumping upward from GROUND_Y must not snap back to ground');
  assert.ok(duckState.player.vy < 0);

  // 6. Pre-clamp vy stomp detection: player falling onto grounded Hopper on exact ground-contact frame stomps instead of taking damage
  const stompState = startNewRun(createInitialState(0, 'title', 'stride'));
  stompState.hazardCooldown = 999;
  stompState.player.onGround = false;
  stompState.player.y = GROUND_Y - 12;
  stompState.player.vy = 480;
  stompState.hazards.push({
    id: 9001,
    kind: 'hopper',
    x: stompState.player.x,
    y: GROUND_Y - 16,
    width: 18,
    height: 16,
    baseY: GROUND_Y - 16,
    vx: 0,
    vy: 0,
    phaseTimer: 10,
    telegraphTimer: 0,
    telegraphSounded: false,
    isActive: false,
    stomped: false,
    koTimer: 0,
    koVx: 0,
    koVy: 0,
    hitFlash: 0,
  });
  const hpBefore = stompState.player.hp;
  stepSimulation(stompState, 0.03, IDLE_INPUT, rng);
  assert.equal(stompState.player.hp, hpBefore, 'Pre-clamp vy must register stomp on ground-contact frame');
  assert.equal(stompState.stomps, 1);

  // 7. Enraged boss high-shot Y parity (GROUND_Y - 21)
  const bossState = startNewRun(createInitialState(0, 'title', 'stride'));
  const boss = spawnBoss(bossState, 2);
  boss.x = boss.targetX;
  boss.phaseTimer = 0.2;
  boss.hp = 1; // <= 50% triggers enraged
  boss.projTimer = 0.01;
  // rng returning 0.9 picks highShot (lowShot is rng() < 0.5)
  stepSimulation(bossState, 1 / 60, IDLE_INPUT, () => 0.9);
  assert.equal(boss.enraged, true);
  assert.equal(bossState.bossProjectiles.length, 1);
  assert.equal(
    bossState.bossProjectiles[0].y,
    GROUND_Y - BOSS_HIGH_SHOT_OFFSET,
    'Enraged boss high-shot must fire at GROUND_Y - 21',
  );
});

test('v5.0 Movement Tech: Air Dash, Volt Spark Shock Dash, Ground Slam, Terra Golem Heavy Slam, crumbling shatter, and 2x grounded boss damage', () => {
  const rng = makeSeededRng(5002);

  // 1. Air Dash: zero gravity during dash, brief invuln, cooldown, audio event
  const st = startNewRun(createInitialState(0, 'title', 'stride'));
  st.hazardCooldown = 999;
  st.player.onGround = false;
  st.player.y = 140;
  st.player.vy = 180;
  stepSimulation(st, 1 / 60, { ...IDLE_INPUT, dashJustPressed: true }, rng);
  assert.ok(st.player.dashTimer > 0 && st.player.dashTimer <= AIR_DASH_DURATION);
  assert.ok(st.player.dashCooldown > 2.5 && st.player.dashCooldown <= AIR_DASH_COOLDOWN);
  assert.equal(st.player.vy, 0, 'Air Dash must suspend gravity');
  assert.equal(st.player.y, 140, 'Air Dash must hold altitude');
  assert.ok(st.player.invulnTimer > 0);
  assert.equal(st.runDashes, 1);
  assert.ok(st.audioQueue.some((e) => e.type === 'dash'));
  // Cooldown prevents immediate re-dash
  assert.equal(tryAirDash(st, rng), false);

  // 2. Volt Spark Shock Dash zaps 1 visible hazard ahead for +75 ZAP!
  const volt = startNewRun(createInitialState(0, 'title', 'volt'));
  volt.hazardCooldown = 999;
  volt.hazards.push({
    id: 9101,
    kind: 'spike',
    x: volt.player.x + 80,
    y: GROUND_Y - 18,
    width: 14,
    height: 18,
    baseY: GROUND_Y - 18,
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
  const voltBonusBefore = volt.bonusScore;
  assert.equal(tryAirDash(volt, rng), true);
  assert.equal(volt.hazards.length, 0, 'Volt Spark Shock Dash must zap 1 visible hazard ahead');
  assert.equal(volt.bonusScore, voltBonusBefore + 75);
  assert.ok(volt.voltArcTimer > 0);

  // 3. Ground Slam arms at >= 42px drop, auto-stomps grounded Hoppers, shatters crumbling platforms
  const slam = startNewRun(createInitialState(0, 'title', 'stride'));
  slam.hazardCooldown = 999;
  slam.player.onGround = false;
  slam.player.y = GROUND_Y - 60; // 60px drop >= 42px
  slam.player.vy = 260;
  slam.platforms.push({
    id: 9102,
    x: slam.player.x - 10,
    y: GROUND_Y - 30,
    width: 64,
    height: 10,
    kind: 'crumbling',
  });
  slam.hazards.push({
    id: 9103,
    kind: 'hopper',
    x: slam.player.x + 50,
    y: GROUND_Y - 16,
    width: 18,
    height: 16,
    baseY: GROUND_Y - 16,
    vx: 0,
    vy: 0,
    phaseTimer: 10,
    telegraphTimer: 0,
    telegraphSounded: false,
    isActive: false,
    stomped: false,
    koTimer: 0,
    koVx: 0,
    koVy: 0,
    hitFlash: 0,
  });
  for (let i = 0; i < 20 && !slam.player.onGround; i++) {
    stepSimulation(
      slam,
      1 / 60,
      { ...IDLE_INPUT, duckHeld: true, duckJustPressed: i === 0 },
      rng,
    );
  }
  assert.equal(slam.platforms[0].collapsed, true, 'Ground Slam must shatter crumbling platform immediately');
  assert.ok(slam.player.slamShockwaveTimer > 0);
  assert.equal(slam.player.slamShockwaveRadius, GROUND_SLAM_RADIUS);
  assert.equal(slam.runSlamKos, 1, 'Ground Slam shockwave must auto-stomp grounded Hopper within radius');
  assert.ok(slam.audioQueue.some((e) => e.type === 'slam'));

  // 4. Terra Golem: 4 Max HP + Heavy Slam from ANY height (< 42px) with 68px radius
  const golem = startNewRun(createInitialState(0, 'title', 'golem'));
  assert.equal(golem.player.maxHp, 4);
  golem.hazardCooldown = 999;
  golem.player.onGround = false;
  golem.player.y = GROUND_Y - 14; // only 14px drop (< 42px)
  golem.player.vy = 200;
  for (let i = 0; i < 10 && !golem.player.onGround; i++) {
    stepSimulation(
      golem,
      1 / 60,
      { ...IDLE_INPUT, duckHeld: true, duckJustPressed: i === 0 },
      rng,
    );
  }
  assert.ok(golem.player.slamShockwaveTimer > 0, 'Terra Golem must slam from any airborne height');
  assert.equal(golem.player.slamShockwaveRadius, GOLEM_GROUND_SLAM_RADIUS);

  // 5. Ground Slam deals 2x damage to grounded Boss (beetle/golem/krampus)
  const bossSlam = startNewRun(createInitialState(0, 'title', 'stride'));
  const boss = spawnBoss(bossSlam, 2); // beetle (grounded, 3 HP)
  boss.x = bossSlam.player.x;
  boss.phaseTimer = 0.2;
  bossSlam.player.onGround = false;
  bossSlam.player.y = boss.y - 2;
  bossSlam.player.vy = 320;
  bossSlam.player.slamArmed = true;
  bossSlam.player.slamFallStartY = GROUND_Y - 80;
  stepSimulation(bossSlam, 1 / 60, { ...IDLE_INPUT, duckHeld: true }, rng);
  assert.equal(boss.hp, boss.maxHp - 2, 'Ground Slam must deal 2 damage to grounded boss');
});

test('v5.0 Roguelike Relic Draft determinism, Boss KO 0.55s delay -> perkDraft -> selectRelic, and all 12 Relic effects', () => {
  assert.equal(RELIC_CATALOG.length, 12);

  // 1. Deterministic rollRelicChoices excluding owned relics
  const r1 = rollRelicChoices(makeChallengeRng(777), ['vampiricBoots', 'glassCannon'], 3);
  const r2 = rollRelicChoices(makeChallengeRng(777), ['vampiricBoots', 'glassCannon'], 3);
  assert.deepEqual(r1, r2);
  assert.equal(r1.length, 3);
  assert.equal(new Set(r1).size, 3);
  assert.ok(!r1.includes('vampiricBoots') && !r1.includes('glassCannon'));

  // 2. Boss KO -> 0.55s delay -> perkDraft -> selectRelic resumes playing
  const st = startNewRun(createInitialState(0, 'title', 'stride'));
  const rng = makeSeededRng(5003);
  const boss = spawnBoss(st, 2);
  boss.hp = 1;
  boss.x = st.player.x;
  boss.y = st.player.y - 16;
  st.player.turboDashTimer = 1;
  stepSimulation(st, 1 / 60, IDLE_INPUT, rng);
  assert.equal(st.boss, null);
  assert.equal(st.phase, 'playing', 'Should wait 0.55s celebration delay before perkDraft');
  assert.ok(st.pendingRelicDraftTimer > 0.5);
  assert.ok(st.player.emoteTimer > 0, 'Boss KO should trigger hero emote');

  for (let i = 0; i < 40 && st.phase === 'playing'; i++) {
    stepSimulation(st, 1 / 60, IDLE_INPUT, rng);
  }
  assert.equal(st.phase, 'perkDraft');
  assert.equal(st.pendingRelicChoices.length, 3);
  const hudDraft = extractHudSnapshot(st);
  assert.equal(hudDraft.pendingRelicChoices.length, 3);

  const picked = selectRelic(st, 1, rng);
  assert.ok(picked);
  assert.equal(st.phase, 'playing');
  assert.deepEqual(st.activeRelics, [picked]);
  assert.ok(st.audioQueue.some((e) => e.type === 'relic'));
  assert.ok(getRelicDef(picked!).name.length > 0);

  // 3. Glass Cannon: -1 Max HP on pick, +50% score, 2 boss stomp damage
  const gc = startNewRun(createInitialState(0, 'title', 'stride'));
  gc.phase = 'perkDraft';
  gc.pendingRelicChoices = ['glassCannon'];
  selectRelic(gc, 0, rng);
  assert.equal(gc.player.maxHp, 2);
  assert.equal(gc.player.hp, 2);
  const gcBoss = spawnBoss(gc, 2);
  gcBoss.x = gc.player.x;
  gcBoss.phaseTimer = 0.2;
  gc.player.onGround = false;
  gc.player.y = gcBoss.y - 2;
  gc.player.vy = 240;
  stepSimulation(gc, 1 / 60, IDLE_INPUT, rng);
  assert.equal(gcBoss.hp, gcBoss.maxHp - 2, 'Glass Cannon must deal 2 boss stomp damage');

  // 4. Vampiric Boots (5th stomp heals / shields) + Chain Lightning (stomp zaps nearby hazard)
  const vamp = startNewRun(createInitialState(0, 'title', 'stride'));
  vamp.hazardCooldown = 999;
  vamp.activeRelics.push('vampiricBoots', 'chainLightning');
  vamp.vampiricStompCounter = 4;
  vamp.player.hp = 2;
  vamp.player.onGround = false;
  vamp.player.y = GROUND_Y - 18;
  vamp.player.vy = 260;
  vamp.hazards.push(
    {
      id: 9201,
      kind: 'hopper',
      x: vamp.player.x,
      y: GROUND_Y - 16,
      width: 18,
      height: 16,
      baseY: GROUND_Y - 16,
      vx: 0,
      vy: 0,
      phaseTimer: 10,
      telegraphTimer: 0,
      telegraphSounded: false,
      isActive: false,
      stomped: false,
      koTimer: 0,
      koVx: 0,
      koVy: 0,
      hitFlash: 0,
    },
    {
      id: 9202,
      kind: 'spike',
      x: vamp.player.x + 80,
      y: GROUND_Y - 18,
      width: 14,
      height: 18,
      baseY: GROUND_Y - 18,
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
    },
  );
  stepSimulation(vamp, 1 / 60, IDLE_INPUT, rng);
  assert.equal(vamp.player.hp, 3, 'Vampiric Boots 5th stomp must heal +1 HP');
  assert.equal(vamp.hazards[1].stomped, true, 'Chain Lightning must zap nearest hazard within 140px');

  // 5. Zero-G Thrusters: -40% dash cooldown + end-of-dash shockwave
  const zg = startNewRun(createInitialState(0, 'title', 'stride'));
  zg.hazardCooldown = 999;
  zg.activeRelics.push('zeroGThrusters');
  tryAirDash(zg, rng);
  assert.ok(Math.abs(zg.player.dashMaxCooldown - AIR_DASH_COOLDOWN * 0.6) < 0.001);
  zg.bossProjectiles.push({ id: 9203, x: zg.player.x + 24, y: zg.player.y - 12, vx: -100, size: 9 });
  zg.player.dashTimer = 0.01;
  stepSimulation(zg, 0.02, IDLE_INPUT, rng);
  assert.equal(zg.bossProjectiles.length, 0, 'Zero-G Thrusters end-of-dash shockwave clears nearby projectiles');

  // 6. Chrono Shield: shield break grants 3s slow-mo & clears bossProjectiles
  const cs = startNewRun(createInitialState(0, 'title', 'stride'));
  cs.activeRelics.push('chronoShield');
  cs.player.shieldActive = true;
  cs.bossProjectiles.push({ id: 9204, x: 200, y: GROUND_Y - 21, vx: -100, size: 9 });
  applyDamageToPlayer(cs, rng);
  assert.equal(cs.player.shieldActive, false);
  assert.ok(cs.player.slowMoTimer >= 3.0);
  assert.equal(cs.bossProjectiles.length, 0);

  // 7. Combo Keeper: +2s combo duration & retains combo / 2 on hit
  const ck = startNewRun(createInitialState(0, 'title', 'stride'));
  ck.activeRelics.push('comboKeeper');
  ck.combo = 4;
  ck.comboTimer = COMBO_DURATION + 2.0;
  applyDamageToPlayer(ck, rng);
  assert.equal(ck.combo, 2, 'Combo Keeper must retain floor(combo / 2) on damage');
  assert.ok(ck.comboTimer > COMBO_DURATION);

  // 8. Bouncy Sole: 1.14x jump impulse & 1.30x spring launch
  const bs = startNewRun(createInitialState(0, 'title', 'stride'));
  bs.activeRelics.push('bouncySole');
  stepSimulation(bs, 1 / 60, { ...IDLE_INPUT, jumpJustPressed: true, jumpHeld: true }, rng);
  assert.ok(bs.player.vy < JUMP_VELOCITY * 1.05, 'Bouncy Sole must boost jump velocity by 1.14x');
  bs.player.onGround = false;
  bs.player.y = GROUND_Y - 46;
  bs.player.vy = 180;
  bs.platforms.push({ id: 9205, x: bs.player.x - 10, y: GROUND_Y - 44, width: 56, height: 10, kind: 'spring' });
  stepSimulation(bs, 1 / 60, IDLE_INPUT, rng);
  assert.ok(bs.player.vy <= SPRING_LAUNCH_VELOCITY * 1.29, 'Bouncy Sole must boost Spring Pad launch by 1.30x');

  // 9. Midas Magnet (+35% coin value) & Shockwave Slam (2x radius + projectile clear) & Pet Overclock & Lucky Clover
  const mm = startNewRun(createInitialState(0, 'title', 'stride'));
  mm.activeRelics.push('midasMagnet', 'shockwaveSlam', 'petOverclock', 'luckyClover');
  mm.pickups.push({ id: 9206, kind: 'coin', x: mm.player.x, y: mm.player.y - 12, width: 10, height: 10, bobOffset: 0, collected: false });
  stepSimulation(mm, 1 / 60, IDLE_INPUT, rng);
  assert.equal(mm.bonusScore, Math.round(50 * 1.35), 'Midas Magnet must grant +35% coin value');

  mm.player.onGround = false;
  mm.player.y = GROUND_Y - 50;
  mm.player.vy = 420;
  mm.player.slamArmed = true;
  mm.player.slamFallStartY = GROUND_Y - 80;
  mm.bossProjectiles.push({ id: 9207, x: mm.player.x + 70, y: GROUND_Y - 14, vx: -50, size: 9 });
  for (let i = 0; i < 15 && !mm.player.onGround; i++) {
    stepSimulation(mm, 1 / 60, { ...IDLE_INPUT, duckHeld: true }, rng);
  }
  assert.equal(mm.player.slamShockwaveRadius, GROUND_SLAM_RADIUS * 2);
  assert.equal(mm.bossProjectiles.length, 0, 'Shockwave Slam must clear nearby boss projectiles');
});

test('v5.0 Pets (Cyber Cat & Phoenix), Shop Heroes (Volt & Golem), Creator v2 inherited perks & palettes, and 16 Achievements', () => {
  const rng = makeSeededRng(5004);

  // 1. Shop Hero unlocks (Volt 350C, Golem 400C) & 6 Pets (7 entries incl none)
  assert.equal(HERO_CATALOG.length, 7);
  assert.equal(PET_CATALOG.length, 7);
  let shop = addCoinsToBank(createDefaultShopState(), 1800);
  assert.equal(isHeroUnlocked(shop, 'volt'), false);
  assert.equal(getHeroPrice('volt'), VOLT_PRICE);
  assert.equal(getHeroPrice('golem'), GOLEM_PRICE);
  shop = buyHeroCharacter(shop, 'volt');
  shop = buyHeroCharacter(shop, 'golem');
  assert.equal(isHeroUnlocked(shop, 'volt'), true);
  assert.equal(isHeroUnlocked(shop, 'golem'), true);
  shop = buyOrEquipPet(shop, 'cyberCat');
  assert.equal(shop.activePet, 'cyberCat');
  shop = buyOrEquipPet(shop, 'phoenix');
  assert.equal(shop.activePet, 'phoenix');

  // 2. Cyber Cat parries incoming BossProjectile every 14s (+60 PARRY!)
  const catRun = startNewRun(createInitialState(0, 'title'), { petId: 'cyberCat' });
  catRun.petActionTimer = 0.01;
  catRun.bossProjectiles.push({ id: 9301, x: catRun.player.x + 60, y: GROUND_Y - 21, vx: -120, size: 9 });
  stepSimulation(catRun, 1 / 60, IDLE_INPUT, rng);
  assert.equal(catRun.bossProjectiles.length, 0, 'Cyber Cat must parry incoming boss projectile');
  assert.equal(catRun.bonusScore, 60);
  assert.equal(catRun.petActionTimer, 14);

  // 3. Phoenix flame orb grants +2s combo extension + 4s magnet surge + 50 SOLAR!
  const phxRun = startNewRun(createInitialState(0, 'title'), { petId: 'phoenix' });
  phxRun.petActionTimer = 0.01;
  phxRun.comboTimer = 1.5;
  stepSimulation(phxRun, 1 / 60, IDLE_INPUT, rng);
  assert.ok(phxRun.comboTimer >= 3.4, 'Phoenix must extend comboTimer by +2.0s');
  assert.ok(phxRun.player.magnetTimer >= 3.9, 'Phoenix must grant 4.0s magnet surge');
  assert.equal(phxRun.bonusScore, 50);
  assert.equal(phxRun.petActionTimer, 18);

  // 4. Creator v2: 4 new career palettes, emotes, and Custom Hero inherits perkHeroId in engine
  assert.equal(EMOTE_OPTIONS.length, 4);
  assert.equal(HERO_PERK_OPTIONS.length, 7);
  assert.ok(HAIR_OPTIONS.some((h) => h.id === 'volt-plasma'));
  assert.ok(HAIR_OPTIONS.some((h) => h.id === 'solar-phoenix'));
  assert.ok(OUTFIT_OPTIONS.some((o) => o.id === 'neon-runner'));
  assert.ok(OUTFIT_OPTIONS.some((o) => o.id === 'terra-armor'));

  const customCfg = {
    ...createDefaultCustomConfig(),
    perkHeroId: 'golem' as const,
    emote: 'backflip' as const,
  };
  const customSprite = buildCustomSpriteSet(customCfg);
  assert.equal(customSprite.perk, 'HEAVY SLAM');

  const baseCustom = createInitialState(0, 'title', 'custom');
  baseCustom.customCharacter = customCfg;
  const customRun = startNewRun(baseCustom);
  assert.equal(getEffectiveHeroPerk(customRun), 'golem');
  assert.equal(customRun.player.maxHp, 4, 'Custom hero inheriting Golem perk must start with 4 Max HP');

  // 5. Achievements incl. relicHunter, airDasher, slamMaster (expanded to 24 in v6.0)
  assert.ok(ACHIEVEMENTS_CATALOG.length >= 16);
  const ach = evaluateAchievements(createDefaultAchievementsState(), shop, {
    score: 2000,
    distance: 400,
    coins: 50,
    stomps: 5,
    level: 2,
    bossesDefeated: 1,
    isHardcore: false,
    isStormOrRain: false,
    isWinter: false,
    relicsCollected: 3,
    dashes: 10,
    slamKos: 3,
  });
  assert.ok(ach.next.unlockedIds.includes('relicHunter'));
  assert.ok(ach.next.unlockedIds.includes('airDasher'));
  assert.ok(ach.next.unlockedIds.includes('slamMaster'));
});

test('v5.0 Offline Challenge Codes: golden vector parity, round-trip all modes/heroes, validation, and Challenge Run completion', () => {
  // 1. Cross-platform golden vector matching Android ChallengeCodec.kt byte-for-byte
  const goldenSpec = {
    seed: 20261205,
    mode: 'endless' as const,
    startLevel: 1,
    hero: 'volt' as const,
    targetScore: 12500,
  };
  const goldenCode = encodeChallengeCode(goldenSpec);
  assert.equal(goldenCode, 'PS5C-AQE1KVUAAQUAADDUUCY');
  assert.equal(goldenCode.length, 24);
  assert.deepEqual(decodeChallengeCode(goldenCode), goldenSpec);

  // 2. Round-trip every mode and every hero
  const modes = ['endless', 'daily', 'hardcore', 'bossRush', 'odyssey'] as const;
  const heroes = ['stride', 'lily', 'knight', 'ninja', 'astro', 'volt', 'golem', 'custom'] as const;
  for (let i = 0; i < heroes.length; i++) {
    const spec = {
      seed: 100000 + i * 7919,
      mode: modes[i % modes.length],
      startLevel: (i % 8) + 1,
      hero: heroes[i],
      targetScore: 5000 + i * 1234,
    };
    const encoded = encodeChallengeCode(spec);
    assert.equal(encoded.length, 24);
    assert.ok(encoded.startsWith('PS5C-'));
    assert.deepEqual(decodeChallengeCode(encoded), spec);
  }

  // 3. Reject corrupted checksum, wrong prefix, wrong length
  const corrupted = goldenCode.slice(0, -1) + (goldenCode.endsWith('A') ? 'B' : 'A');
  assert.equal(decodeChallengeCode(corrupted), null);
  assert.equal(decodeChallengeCode('PS4C-' + goldenCode.slice(5)), null);
  assert.equal(decodeChallengeCode('PS5C-SHORT'), null);
  assert.equal(decodeChallengeCode(''), null);

  // 4. Challenge Run applies spec & marks challengeBeaten when score >= targetScore
  const challengeSpec = {
    seed: 20261205,
    mode: 'endless' as const,
    startLevel: 3,
    hero: 'volt' as const,
    targetScore: 500,
  };
  const chRun = startChallengeRun(createInitialState(0, 'title'), challengeSpec);
  assert.equal(chRun.characterId, 'volt');
  assert.equal(chRun.level, 3);
  assert.equal(chRun.challengeBeaten, false);
  assert.deepEqual(chRun.activeChallenge, challengeSpec);

  chRun.bonusScore = 600;
  stepSimulation(chRun, 1 / 60, IDLE_INPUT, makeChallengeRng(challengeSpec.seed));
  assert.equal(chRun.challengeBeaten, true, 'Passing targetScore must mark challengeBeaten = true');
  const hud = extractHudSnapshot(chRun);
  assert.equal(hud.challengeBeaten, true);
  assert.deepEqual(hud.activeChallenge, challengeSpec);
});

test('v6.0 Worlds 6-8 & Biomes 8-10 lockstep hex palettes and Challenge Codec startLevel 1..8 + odyssey mode', () => {
  assert.equal(LEVEL_NAMES.length, 8);
  assert.equal(LEVEL_NAMES[5], 'SUNKEN ATLANTIS');
  assert.equal(LEVEL_NAMES[6], 'CLOCKWORK SKYSHIP');
  assert.equal(LEVEL_NAMES[7], 'ASTRAL CITADEL');

  assert.equal(BIOMES.length, 10);
  // Exact cross-platform lockstep hex palettes (#51)
  assert.equal(BIOMES[7].name, 'SUNKEN ATLANTIS');
  assert.equal(BIOMES[7].skyTop, '#062038');
  assert.equal(BIOMES[7].skyMid, '#0E4868');
  assert.equal(BIOMES[7].skyHorizon, '#208898');
  assert.equal(BIOMES[7].grassTop, '#38E8C8');
  assert.equal(BIOMES[7].weather, 'bubbles');

  assert.equal(BIOMES[8].name, 'CLOCKWORK SKYSHIP');
  assert.equal(BIOMES[8].skyTop, '#382218');
  assert.equal(BIOMES[8].skyMid, '#8C4E28');
  assert.equal(BIOMES[8].skyHorizon, '#E8A854');
  assert.equal(BIOMES[8].grassTop, '#E4B444');

  assert.equal(BIOMES[9].name, 'ASTRAL CITADEL');
  assert.equal(BIOMES[9].skyTop, '#08041C');
  assert.equal(BIOMES[9].skyMid, '#240E4C');
  assert.equal(BIOMES[9].skyHorizon, '#682488');
  assert.equal(BIOMES[9].grassTop, '#B878FF');

  // Odyssey mode + Level 8 Challenge code round-trip
  const odySpec = {
    seed: 60808,
    mode: 'odyssey' as const,
    startLevel: 8,
    hero: 'golem' as const,
    targetScore: 7500,
  };
  const code = encodeChallengeCode(odySpec);
  assert.deepEqual(decodeChallengeCode(code), odySpec);
  const run = startChallengeRun(createInitialState(0, 'title'), odySpec);
  assert.equal(run.gameMode, 'odyssey');
  assert.equal(run.level, 8);
  assert.equal(run.zoneIndex, 9);
});

test('v6.0 Environmental Mechanics: Moving Platforms + player carry, Zip-Rails (+15%, jump-exit, duck-drop), Bubble Geysers, and Wind Gusts + Golem headwind immunity', () => {
  const rng = makeSeededRng(6001);

  // 1. Moving Platform vertical oscillation + player carry
  const mpState = startNewRun(createInitialState(0, 'title', 'stride'));
  mpState.hazardCooldown = 999;
  mpState.platformCooldown = 999;
  mpState.platforms.push({
    id: 6001,
    x: mpState.player.x - 10,
    y: GROUND_Y - 56,
    width: 140,
    height: 10,
    kind: 'moving',
    originX: mpState.player.x - 10,
    originY: GROUND_Y - 56,
    patrolAxis: 'y',
    patrolAmp: 20,
    patrolSpeed: 4,
    patrolPhase: 0,
  });
  mpState.player.y = GROUND_Y - 56;
  mpState.player.onGround = true;
  mpState.player.onPlatform = true;
  const startPlatY = mpState.platforms[0].y;
  for (let i = 0; i < 8; i++) {
    stepSimulation(mpState, 1 / 60, IDLE_INPUT, rng);
  }
  assert.notEqual(mpState.platforms[0].y, startPlatY, 'Moving platform must oscillate vertically');
  assert.equal(mpState.player.onPlatform, true, 'Player should stay carried on moving platform');
  assert.ok(
    Math.abs(mpState.player.y - mpState.platforms[0].y) < 0.01,
    'Player Y must stay locked to oscillating moving platform surface',
  );

  // 2. Zip-Rails: latch, +15% speed, grind meters, jump-exit, and duck-drop
  const zrState = startNewRun(createInitialState(0, 'title', 'stride'));
  zrState.hazardCooldown = 999;
  zrState.platformCooldown = 999;
  const normalState = startNewRun(createInitialState(0, 'title', 'stride'));
  normalState.hazardCooldown = 999;
  normalState.platformCooldown = 999;

  zrState.platforms.push({
    id: 6002,
    x: zrState.player.x - 12,
    y: GROUND_Y - 50,
    width: 240,
    height: 6,
    kind: 'zipRail',
  });
  zrState.player.y = GROUND_Y - 52;
  zrState.player.vy = 140;
  zrState.player.onGround = false;

  for (let i = 0; i < 18; i++) {
    stepSimulation(zrState, 1 / 60, IDLE_INPUT, rng);
    stepSimulation(normalState, 1 / 60, IDLE_INPUT, rng);
  }
  assert.equal(zrState.player.grinding, true, 'Player must latch onto Zip-Rail');
  assert.ok(zrState.audioQueue.some((e) => e.type === 'grind'), 'Zip-Rail latch must emit grind SFX');
  assert.ok(zrState.runGrindMeters > 0, 'Grinding must accumulate runGrindMeters');
  assert.ok(zrState.speed > normalState.speed * 1.1, 'Zip-Rail grinding must boost speed by ~15%');

  // Jump-exit off Zip-Rail uses ZIP_RAIL_JUMP_VELOCITY
  stepSimulation(zrState, 1 / 60, { ...IDLE_INPUT, jumpJustPressed: true, jumpHeld: true }, rng);
  assert.equal(zrState.player.grinding, false);
  assert.ok(
    zrState.player.vy <= ZIP_RAIL_JUMP_VELOCITY + 30 && zrState.player.vy < -280,
    `Jump-exit off Zip-Rail should launch near ${ZIP_RAIL_JUMP_VELOCITY}, got ${zrState.player.vy}`,
  );

  // Duck-drop off Zip-Rail
  const zrDrop = startNewRun(createInitialState(0, 'title', 'stride'));
  zrDrop.hazardCooldown = 999;
  zrDrop.platforms.push({
    id: 6003,
    x: zrDrop.player.x - 12,
    y: GROUND_Y - 50,
    width: 200,
    height: 6,
    kind: 'zipRail',
  });
  zrDrop.player.y = GROUND_Y - 50;
  zrDrop.player.onGround = true;
  zrDrop.player.onPlatform = true;
  zrDrop.player.grinding = true;
  stepSimulation(zrDrop, 1 / 60, { ...IDLE_INPUT, duckHeld: true, duckJustPressed: true }, rng);
  assert.equal(zrDrop.player.grinding, false, 'Ducking on Zip-Rail must drop player off');
  assert.ok(zrDrop.player.y > GROUND_Y - 50, 'Duck-drop must move player below rail');

  // 3. World 6 Bubble Geyser updraft lifts player upward toward GEYSER_MAX_UP_VY
  const geyserState = startNewRun(createInitialState(0, 'title', 'stride'));
  geyserState.hazardCooldown = 999;
  geyserState.geysers.push({
    id: 6004,
    x: geyserState.player.x - 10,
    width: 140,
    height: 120,
    phaseTimer: 3.0,
    active: true,
  });
  for (let i = 0; i < 15; i++) {
    stepSimulation(geyserState, 1 / 60, IDLE_INPUT, rng);
  }
  assert.ok(geyserState.player.y < GROUND_Y - 20, 'Bubble Geyser must lift player off the ground');
  assert.ok(
    geyserState.player.vy < 0 && geyserState.player.vy >= GEYSER_MAX_UP_VY - 0.01,
    `Bubble Geyser vy must be upward and capped at ${GEYSER_MAX_UP_VY}, got ${geyserState.player.vy}`,
  );

  // 4. World 8 Wind Gusts (telegraph -> active headwind/tailwind) + Terra Golem headwind immunity
  const strideWind = startNewRun(createInitialState(0, 'title', 'stride'));
  const golemWind = startNewRun(createInitialState(0, 'title', 'golem'));
  strideWind.hazardCooldown = 999;
  golemWind.hazardCooldown = 999;
  strideWind.windDirection = -1;
  strideWind.windTelegraphTimer = 0.05;
  golemWind.windDirection = -1;
  golemWind.windTelegraphTimer = 0.05;

  for (let i = 0; i < 20; i++) {
    stepSimulation(strideWind, 1 / 60, IDLE_INPUT, rng);
    stepSimulation(golemWind, 1 / 60, IDLE_INPUT, rng);
  }
  assert.ok(strideWind.windActiveTimer > 0, 'Wind telegraph must transition to active gust');
  assert.ok(strideWind.audioQueue.some((e) => e.type === 'wind'), 'Wind gust must emit wind SFX');
  assert.ok(
    golemWind.speed > strideWind.speed * 1.08,
    'Terra Golem must be immune to headwind slowdown compared to Stride',
  );

  // Surviving the full gust increments runWindGustsSurvived
  strideWind.windActiveTimer = 0.01;
  stepSimulation(strideWind, 1 / 60, IDLE_INPUT, rng);
  assert.equal(strideWind.runWindGustsSurvived, 1);
  assert.equal(strideWind.windDirection, 0);
  assert.ok(WIND_TELEGRAPH_SECONDS > 0 && WIND_ACTIVE_SECONDS > 0);
});

test('v6.0 Bosses: Abyss Kraken, Chrono Automaton returning gear-saws, and Omega Eclipse 3-phase Final Boss KO', () => {
  const rng = makeSeededRng(6002);

  // 1. Abyss Kraken spawn & KO sets krakenDefeated
  const kRun = startNewRun(createInitialState(0, 'title', 'stride'));
  const kraken = spawnBoss(kRun, 7, 'kraken');
  assert.equal(kraken.kind, 'kraken');
  assert.equal(kraken.name, 'ABYSS KRAKEN');
  kraken.hp = 1;
  kraken.x = kRun.player.x;
  kraken.y = kRun.player.y - 16;
  kRun.player.turboDashTimer = 1;
  stepSimulation(kRun, 1 / 60, IDLE_INPUT, rng);
  assert.equal(kRun.boss, null);
  assert.equal(kRun.krakenDefeated, true);

  // 2. Chrono Automaton fires returning gear-saw projectiles that reverse direction after CHRONO_BOOMERANG_RETURN_AGE
  const aRun = startNewRun(createInitialState(0, 'title', 'stride'));
  const auto = spawnBoss(aRun, 8, 'automaton');
  assert.equal(auto.kind, 'automaton');
  assert.equal(auto.name, 'CHRONO AUTOMATON');
  auto.x = auto.targetX;
  auto.phaseTimer = 0.2;
  auto.projTimer = 0.01;
  stepSimulation(aRun, 1 / 60, IDLE_INPUT, rng);
  assert.equal(aRun.bossProjectiles.length, 1);
  const gear = aRun.bossProjectiles[0];
  assert.equal(gear.returning, true, 'Chrono Automaton projectile must be returning');
  assert.ok(gear.vx < 0, 'Returning gear-saw starts moving left');

  // Keep player safely above gear-saw while age crosses CHRONO_BOOMERANG_RETURN_AGE
  aRun.player.y = 60;
  aRun.player.onGround = false;
  aRun.player.invulnTimer = 5;
  gear.x = 320;
  const stepsToReturn = Math.ceil((CHRONO_BOOMERANG_RETURN_AGE + 0.05) * 60);
  for (let i = 0; i < stepsToReturn; i++) {
    aRun.player.y = 60;
    aRun.player.vy = 0;
    stepSimulation(aRun, 1 / 60, IDLE_INPUT, rng);
  }
  assert.ok(gear.vx > 0, 'Returning gear-saw must reverse to positive vx after return age');

  // Defeat Chrono Automaton -> sets automatonDefeated
  auto.hp = 1;
  auto.stompCooldown = 0;
  auto.x = aRun.player.x;
  aRun.player.y = GROUND_Y;
  aRun.player.onGround = true;
  aRun.player.turboDashTimer = 1;
  stepSimulation(aRun, 1 / 60, IDLE_INPUT, rng);
  assert.equal(aRun.automatonDefeated, true);

  // 3. Omega Eclipse 3-Phase Final Boss (8 HP, Phases 1/2/3, +1500 & +50C & victory SFX on KO)
  const oRun = startNewRun(createInitialState(0, 'title', 'stride'));
  const omega = spawnBoss(oRun, 9, 'omega');
  assert.equal(omega.kind, 'omega');
  assert.equal(omega.name, 'OMEGA ECLIPSE');
  assert.equal(omega.hp, OMEGA_BOSS_HP);
  assert.equal(omega.maxHp, 8);
  assert.equal(oRun.omegaPhase, 1);

  // Drop to 5 HP -> Phase 2
  omega.hp = 5;
  omega.x = omega.targetX;
  omega.phaseTimer = 0.2;
  stepSimulation(oRun, 1 / 60, IDLE_INPUT, rng);
  assert.equal(oRun.omegaPhase, 2);
  assert.equal(omega.enraged, true);

  // Drop to 2 HP -> Phase 3 + headwind surge
  omega.hp = 2;
  stepSimulation(oRun, 1 / 60, IDLE_INPUT, rng);
  assert.equal(oRun.omegaPhase, 3);
  assert.equal(oRun.windDirection, -1);
  assert.ok(oRun.windTelegraphTimer > 0);

  // Final blow -> KO awards +1500 pts, +50C, omegaDefeated, odysseyLoop++, victory SFX
  const coinsBefore = oRun.coins;
  const bonusBefore = oRun.bonusScore;
  omega.hp = 1;
  omega.stompCooldown = 0;
  omega.x = oRun.player.x;
  omega.y = oRun.player.y - 16;
  oRun.player.turboDashTimer = 1;
  stepSimulation(oRun, 1 / 60, IDLE_INPUT, rng);
  assert.equal(oRun.boss, null);
  assert.equal(oRun.omegaDefeated, true);
  assert.equal(oRun.omegaPhase, 0);
  assert.equal(oRun.odysseyLoop, 1);
  assert.equal(oRun.coins, coinsBefore + OMEGA_BOSS_BONUS_COINS);
  assert.ok(oRun.bonusScore >= bonusBefore + OMEGA_BOSS_BONUS_POINTS);
  assert.ok(oRun.audioQueue.some((e) => e.type === 'victory'));
});

test('v6.0 Odyssey 8-Stage Campaign: stages, star computation, unlock progression, starCoin spawns, stage clear, and Run Card Crown/Star/Ghost badges', async () => {
  const rng = makeSeededRng(6003);

  // 1. 8-Stage campaign table & star computation
  assert.equal(ODYSSEY_STAGES.length, 8);
  assert.equal(ODYSSEY_STAGES[0].seed, 60101);
  assert.equal(ODYSSEY_STAGES[0].boss, 'beetle');
  assert.equal(ODYSSEY_STAGES[7].seed, 60808);
  assert.equal(ODYSSEY_STAGES[7].boss, 'omega');
  assert.equal(ODYSSEY_STAGES[7].targetScore, 7500);
  assert.equal(ODYSSEY_STAGES[7].lengthMeters, 450);

  assert.equal(computeStageStars(false, 9999, 1500, 0, 3), 0);
  assert.equal(computeStageStars(true, 1000, 1500, 3, 1), 1);
  assert.equal(computeStageStars(true, 1600, 1500, 3, 2), 2);
  assert.equal(computeStageStars(true, 1000, 1500, 1, 2), 2);
  assert.equal(computeStageStars(true, 1600, 1500, 0, 3), 3);

  // 2. Unlock progression & Odyssey+ unlock
  let progress = createDefaultOdysseyProgress();
  assert.equal(isStageUnlocked(progress, 1), true);
  assert.equal(isStageUnlocked(progress, 2), false);
  assert.equal(progress.odysseyPlusUnlocked, false);

  for (let s = 1; s <= 7; s++) {
    progress = recordOdysseyStageResult(progress, s, 2);
    assert.equal(isStageUnlocked(progress, s + 1), true);
  }
  assert.equal(getTotalOdysseyStars(progress), 14);
  progress = recordOdysseyStageResult(progress, 8, 3, true);
  assert.equal(progress.odysseyPlusUnlocked, true);
  assert.equal(getTotalOdysseyStars(progress), 17);

  // 3. startOdysseyStage spawns 3 starCoins, stage boss at lengthMeters, and clears cleanly with 3 stars
  const stg8 = startOdysseyStage(createInitialState(0, 'title', 'stride'), 8);
  assert.equal(stg8.gameMode, 'odyssey');
  assert.equal(stg8.odysseyStage, 8);
  assert.equal(stg8.zoneIndex, getOdysseyStage(8).biomeIndex);
  stg8.hazardCooldown = 999;

  // Trigger all 3 starCoin spawns by advancing distance
  stg8.distance = 360;
  stepSimulation(stg8, 1 / 60, IDLE_INPUT, rng);
  const starCoins = stg8.pickups.filter((pk) => pk.kind === 'starCoin');
  assert.equal(starCoins.length, 3, 'Odyssey stage must spawn all 3 Star Coins across distance thresholds');

  // Collect all 3 Star Coins
  for (const sc of starCoins) {
    sc.x = stg8.player.x;
    sc.y = stg8.player.y - 12;
  }
  stepSimulation(stg8, 1 / 60, IDLE_INPUT, rng);
  assert.equal(stg8.runStarCoins, 3);
  assert.ok(stg8.audioQueue.some((e) => e.type === 'starCoin'));

  // Reach 450m -> spawns Omega Eclipse Stage 8 boss
  stg8.distance = 451;
  stepSimulation(stg8, 1 / 60, IDLE_INPUT, rng);
  assert.ok(stg8.boss && stg8.boss.kind === 'omega', 'Reaching Stage 8 lengthMeters must spawn Omega Eclipse');

  // Defeat Omega Eclipse -> Odyssey Stage 8 Clear with 3 Stars & Odyssey Crown!
  stg8.bonusScore = 6000;
  stg8.boss!.hp = 1;
  stg8.boss!.x = stg8.player.x;
  stg8.boss!.y = stg8.player.y - 16;
  stg8.player.turboDashTimer = 1;
  stepSimulation(stg8, 1 / 60, IDLE_INPUT, rng);

  assert.equal(stg8.phase, 'gameover');
  assert.equal(stg8.odysseyCleared, true);
  assert.equal(stg8.omegaDefeated, true);
  assert.equal(stg8.odysseyStarsEarned, 3);
  assert.ok(stg8.finalRun !== null);
  assert.equal(stg8.finalRun.odysseyCleared, true);
  assert.equal(stg8.finalRun.omegaDefeated, true);
  assert.equal(stg8.finalRun.odysseyStarsEarned, 3);

  // 4. Run Card v6.0 Odyssey Crown, Stage + Star badge, Ghost Victory badge & LEGENDARY rarity
  const { getCardRarity, getRunCardBadges, buildRunCardShareText } = await import('./runCard');
  const victorySummary = { ...stg8.finalRun, ghostBeaten: true };
  assert.equal(getCardRarity(victorySummary).rarity, 'LEGENDARY');
  const badges = getRunCardBadges(victorySummary);
  assert.equal(badges.odysseyCrown, true);
  assert.equal(badges.odysseyStageLabel, 'ODYSSEY STG 8');
  assert.equal(badges.odysseyStarsText, '★ ★ ★');
  assert.equal(badges.ghostVictoryLabel, 'GHOST BEATEN!');
  const shareText = buildRunCardShareText(victorySummary);
  assert.ok(shareText.includes('ODYSSEY CROWN'));
  assert.ok(shareText.includes('★ ★ ★'));
  assert.ok(shareText.includes('GHOST BEATEN!'));
});

test('v6.0 Offline Ghost Replays: golden vector PS6G-AQAA6sUEAQAAAwAqFAAWjBJAIRE parity, 5Hz recording, live playback + splits, and bounded storage', () => {
  // 1. Exact cross-platform golden vector matching Android GhostReplay.kt (#51)
  const goldenGhost: GhostData = {
    seed: 60101,
    mode: 'odyssey',
    stageOrLevel: 1,
    hero: 'stride',
    finalDistance: 42,
    frames: [
      { deltaDistStep: 20, heightStep: 0, ducking: false, special: false },
      { deltaDistStep: 22, heightStep: 12, ducking: false, special: true },
      { deltaDistStep: 18, heightStep: 0, ducking: true, special: false },
    ],
  };
  const encodedGolden = encodeGhostCode(goldenGhost);
  assert.equal(
    encodedGolden,
    'PS6G-AQAA6sUEAQAAAwAqFAAWjBJAIRE',
    'Ghost golden vector must match Android wire format byte-for-byte',
  );
  assert.deepEqual(decodeGhostCode(encodedGolden), goldenGhost);

  // Reject corrupted checksum & wrong prefix
  const corrupted = encodedGolden.slice(0, -1) + (encodedGolden.endsWith('A') ? 'B' : 'A');
  assert.equal(decodeGhostCode(corrupted), null);
  assert.equal(decodeGhostCode('PS5G-' + encodedGolden.slice(5)), null);
  assert.equal(decodeGhostCode(''), null);

  // 2. sampleGhostPlayback interpolation & completion
  const midSample = sampleGhostPlayback(goldenGhost, GHOST_SAMPLE_INTERVAL * 1.5);
  assert.equal(midSample.finished, false);
  assert.ok(midSample.distanceMeters > 4 && midSample.distanceMeters < 9);
  assert.equal(midSample.special, true);
  const endSample = sampleGhostPlayback(goldenGhost, 5.0);
  assert.equal(endSample.finished, true);
  assert.equal(endSample.distanceMeters, 42);

  // 3. 5Hz Ghost recording & live Ghost playback + ghostSplitMeters + ghostBeaten
  const rng = makeSeededRng(6004);
  const race = startGhostRun(createInitialState(0, 'title', 'volt'), goldenGhost);
  race.hazardCooldown = 999;
  for (let i = 0; i < 60; i++) {
    stepSimulation(race, 1 / 60, IDLE_INPUT, rng);
  }
  const recorded = buildRecordedGhost(race);
  assert.equal(recorded.frames.length, 5, '1.0s of gameplay at 5Hz must record 5 ghost keyframes');
  assert.equal(recorded.hero, 'volt');
  assert.ok(race.ghostState !== null);
  assert.ok(typeof race.ghostSplitMeters === 'number');

  // Surpassing ghost finalDistance marks ghostBeaten = true
  race.distance = 50;
  stepSimulation(race, 1 / 60, IDLE_INPUT, rng);
  assert.equal(race.ghostBeaten, true);
  const hud = extractHudSnapshot(race);
  assert.equal(hud.ghostBeaten, true);
  assert.ok(hud.ghostState !== null);

  // 4. Bounded localStorage Ghost PB persistence (8 Odyssey + 3 recent Daily keys)
  const store = new Map<string, string>();
  const origWindow = (globalThis as Record<string, unknown>).window;
  (globalThis as Record<string, unknown>).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    },
  };
  try {
    assert.equal(saveGhostIfBetter(getOdysseyGhostKey(1), goldenGhost), true);
    // Worse distance does not overwrite PB
    assert.equal(saveGhostIfBetter(getOdysseyGhostKey(1), { ...goldenGhost, finalDistance: 30 }), false);
    // Better distance overwrites PB
    assert.equal(saveGhostIfBetter(getOdysseyGhostKey(1), { ...goldenGhost, finalDistance: 120 }), true);
    assert.equal(loadGhost(getOdysseyGhostKey(1))?.finalDistance, 120);

    // Save 5 daily ghosts -> bounded store retains only the 3 most recent dates
    for (const d of ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']) {
      saveGhostIfBetter(getDailyGhostKey(d), { ...goldenGhost, mode: 'daily', finalDistance: 99 });
    }
    const all = loadAllGhostCodes();
    const dailyKeys = Object.keys(all).filter((k) => k.startsWith('daily_')).sort();
    assert.deepEqual(dailyKeys, ['daily_2026-12-03', 'daily_2026-12-04', 'daily_2026-12-05']);
  } finally {
    if (origWindow === undefined) {
      delete (globalThis as Record<string, unknown>).window;
    } else {
      (globalThis as Record<string, unknown>).window = origWindow;
    }
  }
});

test('v6.0 Chiptune Jukebox (4 new tracks + override + v6 SFX) and all 24 Achievements', () => {
  // 1. Chiptune Jukebox tracks & override
  const audio = new ChiptuneAudio();
  assert.equal(JUKEBOX_TRACKS.length, 12);
  assert.equal(audio.getMusicTrack(), 'auto');
  audio.setBiome(7);
  assert.equal(audio.getActiveThemeId(), 'atlantis');
  audio.setBiome(8);
  assert.equal(audio.getActiveThemeId(), 'clockwork');
  audio.setBiome(9);
  assert.equal(audio.getActiveThemeId(), 'astral');
  audio.setOmegaBossMode(true);
  assert.equal(audio.getActiveThemeId(), 'omegaBoss');
  assert.equal(audio.getThemeNoteCount('omegaBoss'), 32);

  // Manual Jukebox override takes precedence over dynamic biome/boss state
  audio.setMusicTrack('atlantis');
  assert.equal(audio.getMusicTrack(), 'atlantis');
  assert.equal(audio.getActiveThemeId(), 'atlantis');
  audio.setMusicTrack('auto');
  assert.equal(audio.getActiveThemeId(), 'omegaBoss');

  // Playing all 4 new v6.0 SFX drains queue safely in headless Node
  const events = [
    { type: 'grind' as const },
    { type: 'starCoin' as const, count: 2 },
    { type: 'wind' as const, direction: -1 as const },
    { type: 'victory' as const },
  ];
  audio.playEvents(events);
  assert.equal(events.length, 0);

  // 2. All 24 Achievements incl. 8 new v6.0 trophies
  assert.equal(ACHIEVEMENTS_CATALOG.length, 24);
  const shop = createDefaultShopState();
  const { next, newlyUnlocked } = evaluateAchievements(createDefaultAchievementsState(), shop, {
    score: 8000,
    distance: 900,
    coins: 120,
    stomps: 10,
    level: 8,
    bossesDefeated: 3,
    isHardcore: false,
    isStormOrRain: false,
    isWinter: false,
    grindMeters: 160,
    windGustsSurvived: 5,
    krakenDefeated: true,
    automatonDefeated: true,
    omegaDefeated: true,
    odysseyTotalStars: 18,
    ghostBeaten: true,
  });

  const expectedV6Ids = [
    'atlantisDiver',
    'railGrinder',
    'windWalker',
    'krakenSlayer',
    'chronoBreaker',
    'omegaVanquisher',
    'odysseyMaster',
    'ghostRacer',
  ];
  for (const id of expectedV6Ids) {
    assert.ok(next.unlockedIds.includes(id), `v6.0 achievement '${id}' must unlock`);
    assert.ok(newlyUnlocked.some((a) => a.id === id), `v6.0 achievement '${id}' must be in newlyUnlocked`);
  }
  const omegaClaim = claimAchievementReward(next, 'omegaVanquisher');
  assert.equal(omegaClaim.rewardCoins, 350);
});


test('v6.0 Odyssey+ Remix uses Android-parity seed offset (+10000) and ghost round-trips into Remix', () => {
  const stageDef = getOdysseyStage(3);
  const remixRun = startOdysseyStage(createInitialState(0, 'title', 'stride'), 3, undefined, true);
  assert.equal(remixRun.odysseyRemix, true);
  assert.equal(remixRun.ghostSeed, (stageDef.seed + 10000) >>> 0);
  const normalRun = startOdysseyStage(createInitialState(0, 'title', 'stride'), 3);
  assert.equal(normalRun.odysseyRemix, false);
  assert.equal(normalRun.ghostSeed, stageDef.seed >>> 0);

  const remixGhost: GhostData = {
    seed: stageDef.seed + 10000,
    mode: 'odyssey',
    stageOrLevel: 3,
    hero: 'stride',
    finalDistance: 10,
    frames: [],
  };
  const race = startGhostRun(createInitialState(0, 'title', 'stride'), remixGhost);
  assert.equal(race.odysseyRemix, true, 'Remix ghost codes must relaunch Odyssey+ Remix');
  assert.equal(race.ghostSeed, (stageDef.seed + 10000) >>> 0);
  const plainRace = startGhostRun(createInitialState(0, 'title', 'stride'), {
    ...remixGhost,
    seed: stageDef.seed,
  });
  assert.equal(plainRace.odysseyRemix, false);
  assert.equal(plainRace.ghostSeed, stageDef.seed >>> 0);
});

test('Neon Theme defines NEON_BIOME_PALETTE, persists in weather settings, and activates synthwave cyber audio track', () => {
  assert.equal(NEON_BIOME_PALETTE.name, 'NEON OVERDRIVE');
  assert.equal(NEON_BIOME_PALETTE.grassTop, '#00F5FF');
  assert.equal(NEON_BIOME_PALETTE.grassTrim, '#FF2E97');
  assert.equal(NEON_BIOME_PALETTE.celestialColor, '#FF2E97');

  const neonSettings = { ...createDefaultWeatherSettings(), theme: 'neon' as const };
  assert.equal(getEffectiveWeather(neonSettings), null, 'neon theme respects biome/manual weather without forcing snow');

  // Round-trip through localStorage
  const prevWindow = (globalThis as { window?: unknown }).window;
  const store = new Map<string, string>();
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    },
  };
  try {
    saveWeatherSettings(neonSettings);
    const loaded = loadWeatherSettings();
    assert.equal(loaded.theme, 'neon', 'loadWeatherSettings must restore neon theme');
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }

  // Audio routes to cyber synthwave track when neonMode is enabled on auto, while respecting boss & manual overrides
  const audio = new ChiptuneAudio();
  audio.setBiome(0);
  assert.equal(audio.getActiveThemeId(), 'highlands');
  audio.setNeonMode(true);
  assert.equal(audio.getActiveThemeId(), 'cyber', 'neonMode must route auto music to cyber synthwave track');
  audio.setBossMode(true);
  assert.equal(audio.getActiveThemeId(), 'boss', 'bossMode takes precedence over neonMode');
  audio.setBossMode(false);
  audio.setMusicTrack('astral');
  assert.equal(audio.getActiveThemeId(), 'astral', 'manual jukebox override takes precedence over neonMode');
  audio.setMusicTrack('auto');
  audio.setNeonMode(false);
  assert.equal(audio.getActiveThemeId(), 'highlands');
});

test('HD-2D art backdrop resolver maps all 10 themes and worlds to valid WebP backdrop paths', () => {
  assert.equal(Object.keys(BACKDROP_PATHS).length, 10);
  for (const p of Object.values(BACKDROP_PATHS)) {
    assert.ok(p.startsWith('./art/layers/') && p.endsWith('.webp'), `Expected relative WebP layer path, got ${p}`);
  }
  assert.equal(resolveBackdropId({ level: 1, zoneIndex: 0 }, false, false, true), 'neon');
  assert.equal(resolveBackdropId({ level: 1, zoneIndex: 0 }, true, false, false), 'winter');
  assert.equal(resolveBackdropId({ level: 1, zoneIndex: 0 }, false, true, false), 'winter');
  assert.equal(resolveBackdropId({ level: 1, zoneIndex: 0 }), 'highlands');
  assert.equal(resolveBackdropId({ level: 2, zoneIndex: 1 }), 'canyon');
  assert.equal(resolveBackdropId({ level: 3, zoneIndex: 2 }), 'starlight');
  assert.equal(resolveBackdropId({ level: 4, zoneIndex: 3 }), 'dawn');
  assert.equal(resolveBackdropId({ level: 4, zoneIndex: 4 }), 'winter');
  assert.equal(resolveBackdropId({ level: 4, zoneIndex: 5 }), 'volcanic');
  assert.equal(resolveBackdropId({ level: 5, zoneIndex: 6 }), 'neon');
  assert.equal(resolveBackdropId({ level: 6, zoneIndex: 7 }), 'atlantis');
  assert.equal(resolveBackdropId({ level: 7, zoneIndex: 8 }), 'clockwork');
  assert.equal(resolveBackdropId({ level: 8, zoneIndex: 9 }), 'astral');
});


