import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import type { CommandHubTab } from './components/CommandHubModal';
import { GameHud } from './components/GameHud';
import { ModalErrorBoundary } from './components/ModalErrorBoundary';
import { TitleOverlay } from './components/TitleOverlay';

const CommandHubModal = lazy(() =>
  import('./components/CommandHubModal').then((m) => ({ default: m.CommandHubModal })),
);
const CreatorModal = lazy(() =>
  import('./components/CreatorModal').then((m) => ({ default: m.CreatorModal })),
);
const PerkDraftModal = lazy(() =>
  import('./components/PerkDraftModal').then((m) => ({ default: m.PerkDraftModal })),
);
const StatusModal = lazy(() =>
  import('./components/StatusModal').then((m) => ({ default: m.StatusModal })),
);
import {
  claimAchievementReward,
  createDefaultAchievementsState,
  evaluateAchievements,
  loadAchievementsState,
  saveAchievementsState,
  type AchievementDef,
  type AchievementsStorageState,
} from './game/achievements';
import { preloadBackdrops } from './game/artAssets';
import { ChiptuneAudio, loadJukeboxTrack, saveJukeboxTrack } from './game/audio';
import { makeSeededRng, type ChallengeSpec } from './game/challenge';
import {
  computeNightFactor,
  createDefaultWeatherSettings,
  fetchLiveWeather,
  getEffectiveWeather,
  getWeatherEmoji,
  loadWeatherSettings,
  saveWeatherSettings,
  type WeatherSettings,
} from './game/weather';
import {
  BEST_DISTANCE_STORAGE_KEY,
  BEST_SCORE_STORAGE_KEY,
  CHARACTER_STORAGE_KEY,
  MODE_BEST_SCORES_STORAGE_KEY,
  MUTED_STORAGE_KEY,
  RENDER_SCALE,
} from './game/constants';
import {
  createDefaultCreatorState,
  getNewlyUnlockedCosmetics,
  loadCreatorState,
  recordCareerRun,
  saveCreatorState,
  type ColorOption,
  type CreatorStorageState,
} from './game/creator';
import {
  applyRunToDailyMissions,
  claimDailyBonus,
  computeActiveRunBonus,
  getLocalDateKey,
  loadDailyProgress,
  saveDailyProgress,
  syncDailyStateForDate,
  type DailyMission,
  type DailyProgressState,
} from './game/daily';
import {
  buildRecordedGhost,
  createInitialState,
  extractHudSnapshot,
  makeDateSeededRng,
  returnToTitle,
  selectRelic,
  startChallengeRun,
  startGhostRun,
  startNewRun,
  startOdysseyStage,
  stepSimulation,
} from './game/engine';
import {
  encodeGhostCode,
  getDailyGhostKey,
  getOdysseyGhostKey,
  loadAllGhostCodes,
  loadGhost,
  saveGhostIfBetter,
  type GhostData,
} from './game/ghost';
import { triggerHaptic } from './game/haptics';
import {
  createDefaultOdysseyProgress,
  getOdysseyStage,
  getTotalOdysseyStars,
  loadOdysseyProgress,
  recordOdysseyStageResult,
  saveOdysseyProgress,
  type OdysseyProgress,
} from './game/odyssey';
import { getRenderViewport, renderGameWorld } from './game/renderer';
import { renderGameWorld3D, WebGL3DRenderer } from './game/render/voxel3d';
import {
  addCoinsToBank,
  buyHeroCharacter,
  buyOrEquipCape,
  buyOrEquipHat,
  buyOrEquipPet,
  buyOrEquipTrail,
  buyOrToggleGadget,
  buyUpgrade,
  consumeArmedBoosters,
  createDefaultShopState,
  isHeroUnlocked,
  loadShopState,
  recordLeaderboardRun,
  saveShopState,
  type ShopState,
} from './game/shop';
import type {
  CapeId,
  CharacterId,
  CustomCharacterConfig,
  GadgetId,
  GameMode,
  GameState,
  HatId,
  HudSnapshot,
  InputFrame,
  MusicTrackId,
  OrientationMode,
  PetId,
  TrailId,
} from './game/types';

function detectOrientation(): OrientationMode {
  if (typeof window === 'undefined') return 'landscape';
  return window.innerHeight > window.innerWidth ? 'portrait' : 'landscape';
}

function loadBestScore(): number {
  try {
    const raw = window.localStorage.getItem(BEST_SCORE_STORAGE_KEY);
    const parsed = raw ? parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function saveBestScore(score: number): void {
  try {
    window.localStorage.setItem(BEST_SCORE_STORAGE_KEY, String(Math.round(score)));
  } catch {
    // Ignore storage failures in sandboxed frames
  }
}

function loadBestDistance(): number {
  try {
    const raw = window.localStorage.getItem(BEST_DISTANCE_STORAGE_KEY);
    const parsed = raw ? parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function saveBestDistance(distance: number): void {
  try {
    window.localStorage.setItem(BEST_DISTANCE_STORAGE_KEY, String(Math.floor(distance)));
  } catch {
    // Ignore storage failures in sandboxed frames
  }
}

function loadModeBestScores(legacyBest: number): Record<GameMode, number> {
  const base: Record<GameMode, number> = {
    endless: 0,
    daily: 0,
    hardcore: 0,
    bossRush: 0,
    odyssey: 0,
  };
  try {
    const raw = window.localStorage.getItem(MODE_BEST_SCORES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Record<GameMode, unknown>>;
      const safe = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
      base.endless = safe(parsed.endless);
      base.daily = safe(parsed.daily);
      base.hardcore = safe(parsed.hardcore);
      base.bossRush = safe(parsed.bossRush);
      base.odyssey = safe(parsed.odyssey);
    }
  } catch {
    // Ignore storage parse failures
  }
  if (
    base.endless === 0 &&
    base.daily === 0 &&
    base.hardcore === 0 &&
    base.bossRush === 0 &&
    base.odyssey === 0 &&
    legacyBest > 0
  ) {
    base.endless = Math.floor(legacyBest);
  }
  return base;
}

function saveModeBestScores(scores: Record<GameMode, number>): void {
  try {
    window.localStorage.setItem(MODE_BEST_SCORES_STORAGE_KEY, JSON.stringify(scores));
  } catch {
    // Ignore storage failures in sandboxed frames
  }
}

function loadMuted(): boolean {
  try {
    return window.localStorage.getItem(MUTED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function saveMuted(muted: boolean): void {
  try {
    window.localStorage.setItem(MUTED_STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // Ignore storage failures in sandboxed frames
  }
}

function loadCharacter(): CharacterId {
  try {
    const raw = window.localStorage.getItem(CHARACTER_STORAGE_KEY);
    if (raw === 'lily' || raw === 'lacramioara') return 'lily';
    if (
      raw === 'knight' ||
      raw === 'ninja' ||
      raw === 'astro' ||
      raw === 'volt' ||
      raw === 'golem' ||
      raw === 'custom'
    ) {
      return raw;
    }
    return 'stride';
  } catch {
    return 'stride';
  }
}

function saveCharacter(id: CharacterId): void {
  try {
    window.localStorage.setItem(CHARACTER_STORAGE_KEY, id);
  } catch {
    // Ignore storage failures in sandboxed frames
  }
}

function shouldAutostart(): boolean {
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') === '1';
  } catch {
    return false;
  }
}

function hudDiscreteChanged(a: HudSnapshot, b: HudSnapshot): boolean {
  return (
    a.phase !== b.phase ||
    a.gameMode !== b.gameMode ||
    a.characterId !== b.characterId ||
    a.visualTheme !== b.visualTheme ||
    a.zoneName !== b.zoneName ||
    a.coins !== b.coins ||
    a.combo !== b.combo ||
    a.hp !== b.hp ||
    a.maxHp !== b.maxHp ||
    a.damageFlash !== b.damageFlash ||
    a.shieldActive !== b.shieldActive ||
    a.magnetSeconds !== b.magnetSeconds ||
    a.doubleScoreSeconds !== b.doubleScoreSeconds ||
    a.slowMoSeconds !== b.slowMoSeconds ||
    a.turboDashSeconds !== b.turboDashSeconds ||
    a.dashReady !== b.dashReady ||
    Math.ceil(a.dashCooldown * 10) !== Math.ceil(b.dashCooldown * 10) ||
    a.grinding !== b.grinding ||
    a.windDirection !== b.windDirection ||
    (a.windTelegraphTimer > 0) !== (b.windTelegraphTimer > 0) ||
    (a.windActiveTimer > 0) !== (b.windActiveTimer > 0) ||
    a.activeRelics.length !== b.activeRelics.length ||
    a.pendingRelicChoices.length !== b.pendingRelicChoices.length ||
    a.activeChallenge !== b.activeChallenge ||
    a.challengeBeaten !== b.challengeBeaten ||
    a.zoneIndex !== b.zoneIndex ||
    (a.zoneBannerTimer > 0) !== (b.zoneBannerTimer > 0) ||
    a.level !== b.level ||
    a.dayCycleCount !== b.dayCycleCount ||
    (a.levelBannerTimer > 0) !== (b.levelBannerTimer > 0) ||
    a.bossName !== b.bossName ||
    a.bossHp !== b.bossHp ||
    a.bossMaxHp !== b.bossMaxHp ||
    a.omegaDefeated !== b.omegaDefeated ||
    a.omegaPhase !== b.omegaPhase ||
    a.odysseyStage !== b.odysseyStage ||
    a.odysseyRemix !== b.odysseyRemix ||
    a.odysseyCleared !== b.odysseyCleared ||
    a.odysseyStarsEarned !== b.odysseyStarsEarned ||
    a.runStarCoins !== b.runStarCoins ||
    a.activeGhost !== b.activeGhost ||
    a.ghostBeaten !== b.ghostBeaten ||
    a.weatherRegime !== b.weatherRegime ||
    a.playerSurface !== b.playerSurface ||
    a.hydroplaneActive !== b.hydroplaneActive ||
    a.flowOverdriveActive !== b.flowOverdriveActive ||
    a.flowOverdriveSeconds !== b.flowOverdriveSeconds ||
    a.vaultActive !== b.vaultActive ||
    a.finalRun !== b.finalRun
  );
}

function hudContinuousChanged(a: HudSnapshot, b: HudSnapshot, includePhysics = false): boolean {
  if (
    a.score !== b.score ||
    a.bestScore !== b.bestScore ||
    a.distance !== b.distance ||
    a.ghostSplitMeters !== b.ghostSplitMeters ||
    Math.floor(a.flowMeter / 2) !== Math.floor(b.flowMeter / 2)
  ) {
    return true;
  }
  if (includePhysics) {
    return (
      a.physics.speedMs !== b.physics.speedMs ||
      a.physics.kineticEnergyJ !== b.physics.kineticEnergyJ ||
      a.physics.potentialEnergyJ !== b.physics.potentialEnergyJ ||
      a.physics.gForce !== b.physics.gForce ||
      a.physics.dragForceN !== b.physics.dragForceN
    );
  }
  return false;
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const glRendererRef = useRef<WebGL3DRenderer | null>(null);
  const glInitAttemptedRef = useRef(false);
  const audioRef = useRef<ChiptuneAudio | null>(null);
  const stateRef = useRef<GameState | null>(null);
  const runRngRef = useRef<() => number>(Math.random);

  // Unified input hub tracking continuous held intents, active pointer IDs, and edge triggers
  const inputRef = useRef<{
    jumpHeld: boolean;
    jumpQueued: boolean;
    jumpReleaseQueued: boolean;
    duckHeld: boolean;
    duckQueued: boolean;
    dashQueued: boolean;
    keysHeld: Set<string>;
    jumpPointerIds: Set<number>;
    duckPointerIds: Set<number>;
  }>({
    jumpHeld: false,
    jumpQueued: false,
    jumpReleaseQueued: false,
    duckHeld: false,
    duckQueued: false,
    dashQueued: false,
    keysHeld: new Set<string>(),
    jumpPointerIds: new Set<number>(),
    duckPointerIds: new Set<number>(),
  });

  // Tracks touch swipe-right (Air Dash) and swipe-down (Duck/Ground Slam) gestures on canvas
  const canvasSwipeRef = useRef<
    Map<number, { startX: number; startY: number; swipedRight: boolean; swipedDown: boolean }>
  >(new Map());

  // Tracks previous Gamepad button states for clean rising/falling edge detection
  const gamepadPrevRef = useRef<{
    jump: boolean;
    duck: boolean;
    dash: boolean;
    pause: boolean;
  }>({
    jump: false,
    duck: false,
    dash: false,
    pause: false,
  });

  const [muted, setMuted] = useState<boolean>(() => (typeof window !== 'undefined' ? loadMuted() : false));
  const [physicsLabOpen, setPhysicsLabOpen] = useState<boolean>(false);
  const physicsLabOpenRef = useRef<boolean>(false);
  physicsLabOpenRef.current = physicsLabOpen;
  const handleTogglePhysicsLab = useCallback(() => {
    setPhysicsLabOpen((prev) => {
      const next = !prev;
      physicsLabOpenRef.current = next;
      return next;
    });
  }, []);
  const [showTouchControls, setShowTouchControls] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined'
        ? window.localStorage.getItem('pixel_stride_touch_controls') !== '0'
        : true;
    } catch {
      return true;
    }
  });
  const [orientation, setOrientation] = useState<OrientationMode>(() => detectOrientation());
  const orientationRef = useRef<OrientationMode>(orientation);
  orientationRef.current = orientation;
  const [daily, setDaily] = useState<DailyProgressState>(() =>
    typeof window !== 'undefined' ? loadDailyProgress() : syncDailyStateForDate(null, getLocalDateKey()),
  );
  const dailyRef = useRef<DailyProgressState>(daily);
  dailyRef.current = daily;
  const [shop, setShop] = useState<ShopState>(() =>
    typeof window !== 'undefined' ? loadShopState() : createDefaultShopState(),
  );
  const shopRef = useRef<ShopState>(shop);
  shopRef.current = shop;
  const [achievements, setAchievements] = useState<AchievementsStorageState>(() =>
    typeof window !== 'undefined' ? loadAchievementsState() : createDefaultAchievementsState(),
  );
  const achievementsRef = useRef<AchievementsStorageState>(achievements);
  achievementsRef.current = achievements;
  const [creator, setCreator] = useState<CreatorStorageState>(() =>
    typeof window !== 'undefined' ? loadCreatorState() : createDefaultCreatorState(),
  );
  const creatorRef = useRef<CreatorStorageState>(creator);
  creatorRef.current = creator;
  const [weather, setWeather] = useState<WeatherSettings>(() =>
    typeof window !== 'undefined' ? loadWeatherSettings() : createDefaultWeatherSettings(),
  );
  const weatherRef = useRef<WeatherSettings>(weather);
  weatherRef.current = weather;
  const [gameMode, setGameMode] = useState<GameMode>('endless');
  const gameModeRef = useRef<GameMode>(gameMode);
  gameModeRef.current = gameMode;
  const [modeBestScores, setModeBestScores] = useState<Record<GameMode, number>>(() =>
    typeof window !== 'undefined'
      ? loadModeBestScores(loadBestScore())
      : { endless: 0, daily: 0, hardcore: 0, bossRush: 0, odyssey: 0 },
  );
  const [odysseyProgress, setOdysseyProgress] = useState<OdysseyProgress>(() =>
    typeof window !== 'undefined' ? loadOdysseyProgress() : createDefaultOdysseyProgress(),
  );
  const odysseyProgressRef = useRef<OdysseyProgress>(odysseyProgress);
  odysseyProgressRef.current = odysseyProgress;
  const [odysseyRemix, setOdysseyRemix] = useState<boolean>(false);
  const [jukeboxTrack, setJukeboxTrack] = useState<MusicTrackId>(() =>
    typeof window !== 'undefined' ? loadJukeboxTrack() : 'auto',
  );
  const jukeboxTrackRef = useRef<MusicTrackId>(jukeboxTrack);
  jukeboxTrackRef.current = jukeboxTrack;
  const [, setGhostCodes] = useState<Record<string, string>>(() =>
    typeof window !== 'undefined' ? loadAllGhostCodes() : {},
  );
  const [hubOpen, setHubOpen] = useState(false);
  const [hubTab, setHubTab] = useState<CommandHubTab>('play');
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [runCardOpen, setRunCardOpen] = useState(false);
  const openHub = useCallback((tab: CommandHubTab) => {
    setHubTab(tab);
    setHubOpen(true);
  }, []);
  const modalOpenRef = useRef(false);
  modalOpenRef.current = hubOpen || creatorOpen || runCardOpen;
  const [newlyCompletedMissions, setNewlyCompletedMissions] = useState<DailyMission[]>([]);
  const [newlyUnlockedCosmetics, setNewlyUnlockedCosmetics] = useState<ColorOption[]>([]);
  const [newlyUnlockedTrophies, setNewlyUnlockedTrophies] = useState<AchievementDef[]>([]);
  const lastRecordedRunRef = useRef<GameState['finalRun']>(null);
  const lastHudContinuousSyncRef = useRef<number>(0);
  const [hud, setHud] = useState<HudSnapshot>(() => {
    const initialPhase = typeof window !== 'undefined' && shouldAutostart() ? 'playing' : 'title';
    const initial = createInitialState(
      typeof window !== 'undefined' ? loadBestScore() : 0,
      initialPhase,
      typeof window !== 'undefined' ? loadCharacter() : 'stride',
    );
    return extractHudSnapshot(initial);
  });

  const hudRef = useRef<HudSnapshot>(hud);

  const syncDomAndHud = useCallback((nextState: GameState, force = false) => {
    if (document.body.dataset.state !== nextState.phase) {
      document.body.dataset.state = nextState.phase;
    }
    if (
      nextState.phase === 'gameover' &&
      nextState.finalRun &&
      nextState.finalRun !== lastRecordedRunRef.current
    ) {
      lastRecordedRunRef.current = nextState.finalRun;
      const todayKey = getLocalDateKey();
      const synced = syncDailyStateForDate(dailyRef.current, todayKey);
      const { next: updatedDaily, newlyCompleted } = applyRunToDailyMissions(synced, {
        score: nextState.finalRun.score,
        distance: nextState.finalRun.distance,
        coins: nextState.finalRun.coins,
        stomps: nextState.finalRun.stomps,
        zoneIndex: nextState.finalRun.zoneIndex,
      });
      dailyRef.current = updatedDaily;
      setDaily(updatedDaily);
      saveDailyProgress(updatedDaily);
      setNewlyCompletedMissions(newlyCompleted);

      // Update Odyssey Campaign 8-Stage stars & Odyssey+ unlock
      let latestOdyssey = odysseyProgressRef.current;
      if (nextState.finalRun.odysseyStage !== undefined && nextState.finalRun.odysseyCleared) {
        latestOdyssey = recordOdysseyStageResult(
          latestOdyssey,
          nextState.finalRun.odysseyStage,
          nextState.finalRun.odysseyStarsEarned ?? 1,
          Boolean(nextState.finalRun.omegaDefeated),
        );
        odysseyProgressRef.current = latestOdyssey;
        setOdysseyProgress(latestOdyssey);
        saveOdysseyProgress(latestOdyssey);
      }

      // Auto-save Personal Best Offline Ghost Replay on Odyssey or Daily run end
      // Keep Odyssey+ Remix ghosts separate so 1.12x Remix runs never overwrite normal Odyssey PB ghosts!
      if (
        nextState.finalRun.gameMode === 'odyssey' &&
        nextState.finalRun.odysseyStage !== undefined
      ) {
        const ghostKey = getOdysseyGhostKey(
          nextState.finalRun.odysseyStage,
          Boolean(nextState.finalRun.odysseyRemix),
        );
        const saved = saveGhostIfBetter(ghostKey, buildRecordedGhost(nextState));
        if (saved) setGhostCodes(loadAllGhostCodes());
      } else if (nextState.finalRun.gameMode === 'daily') {
        const saved = saveGhostIfBetter(
          getDailyGhostKey(todayKey),
          buildRecordedGhost(nextState),
        );
        if (saved) setGhostCodes(loadAllGhostCodes());
      }

      // Update career stats & check for newly unlocked hero creator cosmetics
      const prevStats = creatorRef.current.stats;
      const nextStats = recordCareerRun(
        prevStats,
        {
          score: nextState.finalRun.score,
          distance: nextState.finalRun.distance,
          coins: nextState.finalRun.coins,
          stomps: nextState.finalRun.stomps,
          zoneIndex: nextState.finalRun.zoneIndex,
        },
        newlyCompleted.length,
      );
      const unlockedNow = getNewlyUnlockedCosmetics(prevStats, nextStats);
      const nextCreator: CreatorStorageState = {
        ...creatorRef.current,
        stats: nextStats,
      };
      creatorRef.current = nextCreator;
      setCreator(nextCreator);
      saveCreatorState(nextCreator);
      setNewlyUnlockedCosmetics(unlockedNow);

      // Bank run coins (2x in Hardcore, +25% with Golden Touch gadget) + update Top-5 local leaderboard
      const hardcoreCoinMult = nextState.finalRun.gameMode === 'hardcore' ? 2 : 1;
      const goldenMult = nextState.gadgets.includes('goldenTouch') ? 1.25 : 1;
      const bankedCoins = Math.ceil(nextState.finalRun.coins * hardcoreCoinMult * goldenMult);
      let nextShop = addCoinsToBank(shopRef.current, bankedCoins);
      nextShop = recordLeaderboardRun(nextShop, {
        score: nextState.finalRun.score,
        distance: nextState.finalRun.distance,
        characterId: nextState.characterId,
        dateKey: todayKey,
      });
      shopRef.current = nextShop;
      setShop(nextShop);
      saveShopState(nextShop);

      // Evaluate v6 Trophy Room achievements (24 total)
      const effWeather = getEffectiveWeather(weatherRef.current);
      const { next: nextAch, newlyUnlocked: unlockedTrophies } = evaluateAchievements(
        achievementsRef.current,
        nextShop,
        {
          score: nextState.finalRun.score,
          distance: nextState.finalRun.distance,
          coins: bankedCoins,
          stomps: nextState.finalRun.stomps,
          level: nextState.finalRun.level,
          bossesDefeated: nextState.finalRun.bossesDefeated,
          isHardcore: nextState.finalRun.gameMode === 'hardcore',
          isStormOrRain: effWeather === 'rain' || effWeather === 'storm',
          isWinter: weatherRef.current.theme === 'winter',
          isChristmas: nextState.finalRun.christmasTheme || weatherRef.current.theme === 'christmas',
          krampusDefeated: nextState.finalRun.krampusDefeated,
          relicsCollected:
            nextState.finalRun.activeRelics?.length ?? nextState.activeRelics.length,
          dashes: nextState.finalRun.dashes ?? nextState.runDashes,
          slamKos: nextState.finalRun.slamKos ?? nextState.runSlamKos,
          grindMeters: nextState.finalRun.runGrindMeters ?? Math.round(nextState.runGrindMeters),
          windGustsSurvived:
            nextState.finalRun.runWindGustsSurvived ?? nextState.runWindGustsSurvived,
          krakenDefeated: nextState.finalRun.krakenDefeated ?? nextState.krakenDefeated,
          automatonDefeated: nextState.finalRun.automatonDefeated ?? nextState.automatonDefeated,
          omegaDefeated: nextState.finalRun.omegaDefeated ?? nextState.omegaDefeated,
          odysseyTotalStars: getTotalOdysseyStars(latestOdyssey),
          ghostBeaten: nextState.finalRun.ghostBeaten ?? nextState.ghostBeaten,
        },
      );
      achievementsRef.current = nextAch;
      setAchievements(nextAch);
      saveAchievementsState(nextAch);
      setNewlyUnlockedTrophies(unlockedTrophies);

      if (
        newlyCompleted.length > 0 ||
        unlockedNow.length > 0 ||
        unlockedTrophies.length > 0
      ) {
        audioRef.current?.playEvents([{ type: 'powerup', kind: 'shield' }]);
        triggerHaptic('mission');
      }
    }
    const nextHud = extractHudSnapshot(nextState);
    const now = performance.now();
    const shouldPush =
      force ||
      hudDiscreteChanged(hudRef.current, nextHud) ||
      (hudContinuousChanged(hudRef.current, nextHud, physicsLabOpenRef.current) &&
        now - lastHudContinuousSyncRef.current >= (physicsLabOpenRef.current ? 65 : 95));
    if (shouldPush) {
      lastHudContinuousSyncRef.current = now;
      hudRef.current = nextHud;
      setHud(nextHud);
    }
  }, []);

  const syncShopAchievements = useCallback((nextShop: ShopState) => {
    const { next: nextAch, newlyUnlocked } = evaluateAchievements(achievementsRef.current, nextShop);
    if (nextAch !== achievementsRef.current) {
      achievementsRef.current = nextAch;
      setAchievements(nextAch);
      saveAchievementsState(nextAch);
      if (newlyUnlocked.length > 0) {
        triggerHaptic('mission');
      }
    }
  }, []);

  const clearHeldInputs = useCallback(() => {
    const inp = inputRef.current;
    inp.keysHeld.clear();
    inp.jumpPointerIds.clear();
    inp.duckPointerIds.clear();
    canvasSwipeRef.current.clear();
    inp.jumpHeld = false;
    inp.jumpQueued = false;
    inp.jumpReleaseQueued = false;
    inp.duckHeld = false;
    inp.duckQueued = false;
    inp.dashQueued = false;
  }, []);

  const handleToggleTouchControls = useCallback(() => {
    setShowTouchControls((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('pixel_stride_touch_controls', next ? '1' : '0');
      } catch {
        // Ignore storage failures
      }
      return next;
    });
  }, []);

  const handleOpenShop = useCallback(() => {
    openHub('heroes');
  }, [openHub]);

  const handleSelectJukeboxTrack = useCallback((track: MusicTrackId) => {
    jukeboxTrackRef.current = track;
    setJukeboxTrack(track);
    saveJukeboxTrack(track);
    audioRef.current?.setMusicTrack(track);
  }, []);

  const prepareCommonRunLaunch = useCallback(
    (mode: GameMode) => {
      clearHeldInputs();
      setHubOpen(false);
      setCreatorOpen(false);
      setRunCardOpen(false);
      setNewlyCompletedMissions([]);
      setNewlyUnlockedCosmetics([]);
      setNewlyUnlockedTrophies([]);
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      const todayKey = getLocalDateKey();
      const syncedDaily = syncDailyStateForDate(dailyRef.current, todayKey);
      if (syncedDaily !== dailyRef.current) {
        dailyRef.current = syncedDaily;
        setDaily(syncedDaily);
        saveDailyProgress(syncedDaily);
      }
      const dailyBonus = computeActiveRunBonus(syncedDaily);
      const { nextShop: postBoosterShop, consumed } = consumeArmedBoosters(shopRef.current);
      if (postBoosterShop !== shopRef.current) {
        shopRef.current = postBoosterShop;
        setShop(postBoosterShop);
        saveShopState(postBoosterShop);
      }
      const currentShop = shopRef.current;
      return {
        todayKey,
        commonModifiers: {
          ...dailyBonus,
          startWithShield: dailyBonus.startWithShield || consumed.includes('shieldPack'),
          startDoubleScoreSeconds: consumed.includes('doublePotion') ? 15 : 0,
          startTurboDashSeconds: consumed.includes('headStart') ? 5 : 0,
          magnetDurationBonus: currentShop.upgrades.magnetLevel * 1.5,
          coinBonusPoints: currentShop.upgrades.coinValueLevel * 15,
          powerupCooldownReduction: currentShop.upgrades.powerupFreqLevel * 1.8,
          trailId: currentShop.activeTrail,
          hatId: currentShop.activeHat,
          capeId: currentShop.activeCape,
          petId: currentShop.activePet,
          gameMode: mode,
          gadgets: currentShop.equippedGadgets,
          christmasTheme: weatherRef.current.theme === 'christmas',
        },
      };
    },
    [clearHeldInputs],
  );

  const finalizeRunStart = useCallback(
    (next: GameState) => {
      stateRef.current = next;
      saveBestScore(next.bestScore);
      audioRef.current?.setBossMode(false);
      audioRef.current?.setOmegaBossMode(false);
      audioRef.current?.setChristmasMode(weatherRef.current.theme === 'christmas');
      audioRef.current?.setNeonMode(weatherRef.current.theme === 'neon');
      audioRef.current?.setPlasticMode(weatherRef.current.theme === 'plastic');
      audioRef.current?.setMusicTrack(jukeboxTrackRef.current);
      audioRef.current?.setBiome(next.zoneIndex);
      audioRef.current?.playEvents(next.audioQueue);
      audioRef.current?.startMusic();
      syncDomAndHud(next, true);
    },
    [syncDomAndHud],
  );

  const launchRunWithChallenge = useCallback(
    (challengeSpec: ChallengeSpec | null) => {
      const curr = stateRef.current;
      if (!curr) return;
      const mode = challengeSpec ? challengeSpec.mode : gameModeRef.current;
      const { todayKey, commonModifiers } = prepareCommonRunLaunch(mode);
      if (challengeSpec) {
        gameModeRef.current = challengeSpec.mode;
        setGameMode(challengeSpec.mode);
        curr.characterId = challengeSpec.hero;
        runRngRef.current = makeSeededRng(challengeSpec.seed);
      } else {
        runRngRef.current = mode === 'daily' ? makeDateSeededRng(todayKey) : Math.random;
      }
      curr.customCharacter = creatorRef.current.config;
      const dailyGhost =
        !challengeSpec && mode === 'daily' ? loadGhost(getDailyGhostKey(todayKey)) : null;
      const next = challengeSpec
        ? startChallengeRun(curr, challengeSpec, commonModifiers)
        : startNewRun(curr, {
            ...commonModifiers,
            activeChallenge: null,
            activeGhost: dailyGhost ?? undefined,
          });
      finalizeRunStart(next);
    },
    [finalizeRunStart, prepareCommonRunLaunch],
  );

  const handleStartOdysseyStage = useCallback(
    (stage: number, remix: boolean) => {
      const curr = stateRef.current;
      if (!curr) return;
      const stageDef = getOdysseyStage(stage);
      const activeRemix = remix && odysseyProgressRef.current.odysseyPlusUnlocked;
      const { commonModifiers } = prepareCommonRunLaunch('odyssey');
      gameModeRef.current = 'odyssey';
      setGameMode('odyssey');
      curr.customCharacter = creatorRef.current.config;
      runRngRef.current = makeSeededRng(activeRemix ? stageDef.seed + 10000 : stageDef.seed);
      const savedGhost = loadGhost(getOdysseyGhostKey(stageDef.stage, activeRemix));
      const next = startOdysseyStage(
        curr,
        stageDef.stage,
        {
          ...commonModifiers,
          activeGhost: savedGhost ?? undefined,
        },
        activeRemix,
      );
      finalizeRunStart(next);
    },
    [finalizeRunStart, prepareCommonRunLaunch],
  );

  const handleStartGhost = useCallback(
    (ghost: GhostData) => {
      const curr = stateRef.current;
      if (!curr) return;
      const { commonModifiers } = prepareCommonRunLaunch(ghost.mode);
      gameModeRef.current = ghost.mode;
      setGameMode(ghost.mode);
      curr.customCharacter = creatorRef.current.config;
      runRngRef.current = makeSeededRng(ghost.seed);
      const next = startGhostRun(curr, ghost, commonModifiers);
      finalizeRunStart(next);
    },
    [finalizeRunStart, prepareCommonRunLaunch],
  );

  const handleNextOdysseyStage = useCallback(() => {
    const curr = stateRef.current;
    if (!curr || curr.odysseyStage === null || curr.odysseyStage >= 8) return;
    handleStartOdysseyStage(curr.odysseyStage + 1, curr.odysseyRemix);
  }, [handleStartOdysseyStage]);

  const handleStartOrRestart = useCallback(() => {
    const curr = stateRef.current;
    if (curr?.phase === 'title' && gameModeRef.current === 'odyssey') {
      openHub('play');
      return;
    }
    if (curr && curr.phase !== 'title' && curr.activeChallenge) {
      launchRunWithChallenge(curr.activeChallenge);
      return;
    }
    if (curr && curr.phase !== 'title' && curr.activeGhost && curr.gameMode !== 'daily') {
      const localPb =
        curr.odysseyStage !== null
          ? loadGhost(getOdysseyGhostKey(curr.odysseyStage, curr.odysseyRemix))
          : null;
      const isImportedGhost =
        curr.odysseyStage === null ||
        !localPb ||
        encodeGhostCode(localPb) !== encodeGhostCode(curr.activeGhost);
      if (isImportedGhost) {
        handleStartGhost(curr.activeGhost);
        return;
      }
    }
    if (curr && curr.phase !== 'title' && curr.odysseyStage !== null) {
      handleStartOdysseyStage(curr.odysseyStage, curr.odysseyRemix);
      return;
    }
    launchRunWithChallenge(null);
  }, [handleStartGhost, handleStartOdysseyStage, launchRunWithChallenge, openHub]);

  const handleStartChallenge = useCallback(
    (spec: ChallengeSpec) => {
      launchRunWithChallenge(spec);
    },
    [launchRunWithChallenge],
  );

  const handleSelectRelic = useCallback(
    (index: number) => {
      const curr = stateRef.current;
      if (!curr || curr.phase !== 'perkDraft') return;
      const picked = selectRelic(curr, index, runRngRef.current);
      if (!picked) return;
      clearHeldInputs();
      audioRef.current?.startMusic();
      audioRef.current?.playEvents(curr.audioQueue);
      triggerHaptic('powerup');
      syncDomAndHud(curr, true);
    },
    [clearHeldInputs, syncDomAndHud],
  );

  const handleCreatorChange = useCallback((nextConfig: CustomCharacterConfig) => {
    const nextCreator: CreatorStorageState = {
      ...creatorRef.current,
      config: nextConfig,
    };
    creatorRef.current = nextCreator;
    setCreator(nextCreator);
    saveCreatorState(nextCreator);
    if (stateRef.current) {
      stateRef.current.customCharacter = nextConfig;
    }
  }, []);

  const handleSaveCustomHero = useCallback(() => {
    saveCharacter('custom');
    const curr = stateRef.current;
    if (curr) {
      curr.characterId = 'custom';
      curr.customCharacter = creatorRef.current.config;
      syncDomAndHud(curr, true);
    }
    setCreatorOpen(false);
    audioRef.current?.playEvents([{ type: 'coin', combo: 3 }]);
  }, [syncDomAndHud]);

  const handleClaimDaily = useCallback(() => {
    const synced = syncDailyStateForDate(dailyRef.current, getLocalDateKey());
    const claimed = claimDailyBonus(synced);
    dailyRef.current = claimed;
    setDaily(claimed);
    saveDailyProgress(claimed);
    audioRef.current?.playEvents([{ type: 'powerup', kind: 'shield' }]);
    triggerHaptic('powerup');
  }, []);

  const handleClaimAchievement = useCallback((id: string) => {
    const { next: nextAch, rewardCoins } = claimAchievementReward(achievementsRef.current, id);
    if (rewardCoins > 0) {
      achievementsRef.current = nextAch;
      setAchievements(nextAch);
      saveAchievementsState(nextAch);
      const nextShop = addCoinsToBank(shopRef.current, rewardCoins);
      shopRef.current = nextShop;
      setShop(nextShop);
      saveShopState(nextShop);
      audioRef.current?.playEvents([{ type: 'coin', combo: 5 }]);
      triggerHaptic('mission');
    }
  }, []);

  const handleBuyHero = useCallback(
    (heroId: CharacterId) => {
      const next = buyHeroCharacter(shopRef.current, heroId);
      if (next !== shopRef.current) {
        shopRef.current = next;
        setShop(next);
        saveShopState(next);
        saveCharacter(heroId);
        const curr = stateRef.current;
        if (curr) {
          curr.characterId = heroId;
          syncDomAndHud(curr, true);
        }
        audioRef.current?.playEvents([{ type: 'powerup', kind: 'shield' }]);
        triggerHaptic('powerup');
      }
    },
    [syncDomAndHud],
  );

  const handleBuyUpgrade = useCallback((key: keyof ShopState['upgrades']) => {
    const next = buyUpgrade(shopRef.current, key);
    if (next !== shopRef.current) {
      shopRef.current = next;
      setShop(next);
      saveShopState(next);
      audioRef.current?.playEvents([{ type: 'powerup', kind: 'magnet' }]);
      triggerHaptic('powerup');
    }
  }, []);

  const handleSelectTrail = useCallback((id: TrailId) => {
    const next = buyOrEquipTrail(shopRef.current, id);
    if (next !== shopRef.current) {
      shopRef.current = next;
      setShop(next);
      saveShopState(next);
      audioRef.current?.playEvents([{ type: 'coin', combo: 2 }]);
    }
  }, []);

  const handleSelectHat = useCallback(
    (id: HatId) => {
      const next = buyOrEquipHat(shopRef.current, id);
      if (next !== shopRef.current) {
        shopRef.current = next;
        setShop(next);
        saveShopState(next);
        if (stateRef.current) stateRef.current.hatId = next.activeHat;
        syncShopAchievements(next);
        audioRef.current?.playEvents([{ type: 'coin', combo: 3 }]);
        triggerHaptic('powerup');
      }
    },
    [syncShopAchievements],
  );

  const handleSelectCape = useCallback(
    (id: CapeId) => {
      const next = buyOrEquipCape(shopRef.current, id);
      if (next !== shopRef.current) {
        shopRef.current = next;
        setShop(next);
        saveShopState(next);
        if (stateRef.current) stateRef.current.capeId = next.activeCape;
        syncShopAchievements(next);
        audioRef.current?.playEvents([{ type: 'coin', combo: 3 }]);
        triggerHaptic('powerup');
      }
    },
    [syncShopAchievements],
  );

  const handleSelectPet = useCallback(
    (id: PetId) => {
      const next = buyOrEquipPet(shopRef.current, id);
      if (next !== shopRef.current) {
        shopRef.current = next;
        setShop(next);
        saveShopState(next);
        if (stateRef.current) stateRef.current.petId = next.activePet;
        syncShopAchievements(next);
        audioRef.current?.playEvents([{ type: 'powerup', kind: 'heart' }]);
        triggerHaptic('powerup');
      }
    },
    [syncShopAchievements],
  );

  const handleBuyOrToggleGadget = useCallback((id: GadgetId) => {
    const next = buyOrToggleGadget(shopRef.current, id);
    if (next !== shopRef.current) {
      shopRef.current = next;
      setShop(next);
      saveShopState(next);
      if (stateRef.current) stateRef.current.gadgets = [...next.equippedGadgets];
      audioRef.current?.playEvents([{ type: 'powerup', kind: 'magnet' }]);
      triggerHaptic('powerup');
    }
  }, []);

  const handleSelectGameMode = useCallback((mode: GameMode) => {
    gameModeRef.current = mode;
    setGameMode(mode);
    if (stateRef.current) {
      stateRef.current.gameMode = mode;
    }
    audioRef.current?.playEvents([{ type: 'coin', combo: 2 }]);
  }, []);

  const handleTogglePause = useCallback(() => {
    const curr = stateRef.current;
    if (!curr) return;
    if (curr.phase === 'playing') {
      curr.phase = 'paused';
      clearHeldInputs();
      audioRef.current?.stopMusic();
      syncDomAndHud(curr, true);
    } else if (curr.phase === 'paused') {
      curr.phase = 'playing';
      clearHeldInputs();
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      audioRef.current?.startMusic();
      syncDomAndHud(curr, true);
    }
  }, [clearHeldInputs, syncDomAndHud]);

  const handleReturnToTitle = useCallback(() => {
    const curr = stateRef.current;
    if (!curr) return;
    clearHeldInputs();
    audioRef.current?.stopMusic();
    const next = returnToTitle(curr);
    stateRef.current = next;
    saveBestScore(next.bestScore);
    syncDomAndHud(next, true);
  }, [clearHeldInputs, syncDomAndHud]);

  const handleSelectCharacter = useCallback(
    (id: CharacterId) => {
      saveCharacter(id);
      const curr = stateRef.current;
      if (!curr) return;
      curr.characterId = id;
      syncDomAndHud(curr, true);
    },
    [syncDomAndHud],
  );

  const handleToggleMute = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const nowMuted = audio.toggleMute();
    setMuted(nowMuted);
    saveMuted(nowMuted);
    if (!nowMuted && stateRef.current?.phase === 'playing') {
      audio.startMusic();
    }
  }, []);

  const handleToggle3D = useCallback(() => {
    const curr = weatherRef.current;
    const next: WeatherSettings = {
      ...curr,
      render3D: !curr.render3D,
    };
    weatherRef.current = next;
    setWeather(next);
    saveWeatherSettings(next);
    audioRef.current?.playEvents([{ type: 'coin', combo: next.render3D ? 4 : 2 }]);
  }, []);

  const handleCycleCamera3D = useCallback(() => {
    const curr = weatherRef.current;
    const next: WeatherSettings = {
      ...curr,
      camera3D: curr.camera3D === 'diorama' ? 'chase' : 'diorama',
    };
    weatherRef.current = next;
    setWeather(next);
    saveWeatherSettings(next);
    audioRef.current?.playEvents([{ type: 'coin', combo: 3 }]);
  }, []);

  // Store latest handlers in refs so the mount-once game loop & keyboard listeners never tear down
  const handlersRef = useRef({
    handleStartOrRestart,
    handleTogglePause,
    handleToggleMute,
    handleToggle3D,
    handleCycleCamera3D,
    clearHeldInputs,
    syncDomAndHud,
  });
  handlersRef.current = {
    handleStartOrRestart,
    handleTogglePause,
    handleToggleMute,
    handleToggle3D,
    handleCycleCamera3D,
    clearHeldInputs,
    syncDomAndHud,
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const audio = new ChiptuneAudio();
    audio.setMuted(loadMuted());
    audio.setMusicTrack(jukeboxTrackRef.current);
    audioRef.current = audio;

    const autoStart = shouldAutostart();
    const initialBest = loadBestScore();
    const initialBestDist = loadBestDistance();
    const initialModeBests = loadModeBestScores(initialBest);
    const rawCharacter = loadCharacter();
    const initialCharacter: CharacterId = isHeroUnlocked(shopRef.current, rawCharacter)
      ? rawCharacter
      : 'stride';
    if (initialCharacter !== rawCharacter) {
      saveCharacter(initialCharacter);
    }
    const baseState = createInitialState(initialBest, 'title', initialCharacter);
    baseState.modeBestScores = { ...initialModeBests };
    baseState.bestDistance = initialBestDist;
    baseState.runStartBestDistance = initialBestDist;
    baseState.customCharacter = creatorRef.current.config;
    baseState.hatId = shopRef.current.activeHat;
    baseState.capeId = shopRef.current.activeCape;
    baseState.petId = shopRef.current.activePet;
    baseState.trailId = shopRef.current.activeTrail;
    baseState.gameMode = gameModeRef.current;
    baseState.visualTheme = weatherRef.current.theme;
    baseState.christmasTheme = weatherRef.current.theme === 'christmas';
    baseState.gadgets = [...shopRef.current.equippedGadgets];
    audio.setChristmasMode(weatherRef.current.theme === 'christmas');
    audio.setNeonMode(weatherRef.current.theme === 'neon');
    audio.setPlasticMode(weatherRef.current.theme === 'plastic');
    const initialState = autoStart
      ? startNewRun(baseState, {
          ...computeActiveRunBonus(dailyRef.current),
          magnetDurationBonus: shopRef.current.upgrades.magnetLevel * 1.5,
          coinBonusPoints: shopRef.current.upgrades.coinValueLevel * 15,
          powerupCooldownReduction: shopRef.current.upgrades.powerupFreqLevel * 1.8,
          trailId: shopRef.current.activeTrail,
          hatId: shopRef.current.activeHat,
          capeId: shopRef.current.activeCape,
          petId: shopRef.current.activePet,
          gameMode: gameModeRef.current,
          christmasTheme: weatherRef.current.theme === 'christmas',
          gadgets: shopRef.current.equippedGadgets,
        })
      : baseState;
    if (autoStart) {
      audio.startMusic();
    }
    stateRef.current = initialState;
    document.body.dataset.state = initialState.phase;
    handlersRef.current.syncDomAndHud(initialState, true);

    const isJumpCode = (code: string) =>
      code === 'Space' || code === 'ArrowUp' || code === 'KeyW';
    const isDuckCode = (code: string) => code === 'ArrowDown' || code === 'KeyS';
    const isDashCode = (code: string) =>
      code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyX';

    const onKeyDown = (e: KeyboardEvent) => {
      audio.unlock();
      const st = stateRef.current;
      if (!st) return;

      // Never intercept typing inside Hero Creator or trigger game hotkeys behind open modals
      if (modalOpenRef.current) {
        if (e.code === 'Escape') {
          e.preventDefault();
          setHubOpen(false);
          setCreatorOpen(false);
          setRunCardOpen(false);
        }
        return;
      }

      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }

      if (e.code === 'KeyM') {
        e.preventDefault();
        handlersRef.current.handleToggleMute();
        return;
      }

      if (e.code === 'KeyV' || e.code === 'F3') {
        e.preventDefault();
        handleTogglePhysicsLab();
        return;
      }

      // Relic Draft modal handles [1]/[2]/[3] exclusively
      if (st.phase === 'perkDraft') {
        return;
      }

      if (e.code === 'Digit3') {
        e.preventDefault();
        handlersRef.current.handleToggle3D();
        return;
      }

      if (e.code === 'KeyC' && weatherRef.current.render3D) {
        e.preventDefault();
        handlersRef.current.handleCycleCamera3D();
        return;
      }

      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (st.phase === 'playing' || st.phase === 'paused') {
          e.preventDefault();
          handlersRef.current.handleTogglePause();
        }
        return;
      }

      if (e.code === 'KeyR') {
        if (st.phase === 'playing' || st.phase === 'paused' || st.phase === 'gameover') {
          e.preventDefault();
          handlersRef.current.handleStartOrRestart();
        }
        return;
      }

      // Title, Paused & Game Over keyboard handshake (do NOT hijack Enter/Space on focused buttons!)
      const isInteractiveFocused = Boolean(
        target?.closest('button, a, [role="button"], [role="radio"], [role="tab"]'),
      );
      if (!isInteractiveFocused && (e.code === 'Enter' || e.code === 'Space')) {
        if (st.phase === 'paused') {
          e.preventDefault();
          handlersRef.current.handleTogglePause();
          return;
        }
        if (st.phase === 'title' || st.phase === 'gameover') {
          e.preventDefault();
          handlersRef.current.handleStartOrRestart();
          return;
        }
      }

      if (st.phase !== 'playing') return;

      const inp = inputRef.current;
      if (isJumpCode(e.code)) {
        e.preventDefault();
        if (!inp.keysHeld.has(e.code)) {
          inp.keysHeld.add(e.code);
          inp.jumpHeld = true;
          inp.jumpQueued = true;
        }
      } else if (isDuckCode(e.code)) {
        e.preventDefault();
        if (!inp.keysHeld.has(e.code)) {
          inp.keysHeld.add(e.code);
          inp.duckHeld = true;
          inp.duckQueued = true;
        }
      } else if (isDashCode(e.code)) {
        e.preventDefault();
        if (!inp.keysHeld.has(e.code)) {
          inp.keysHeld.add(e.code);
          inp.dashQueued = true;
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const inp = inputRef.current;
      inp.keysHeld.delete(e.code);
      if (isJumpCode(e.code)) {
        const stillHoldingJump =
          inp.keysHeld.has('Space') ||
          inp.keysHeld.has('ArrowUp') ||
          inp.keysHeld.has('KeyW') ||
          inp.jumpPointerIds.size > 0 ||
          gamepadPrevRef.current.jump;
        if (!stillHoldingJump && inp.jumpHeld) {
          inp.jumpHeld = false;
          inp.jumpReleaseQueued = true;
        }
      } else if (isDuckCode(e.code)) {
        inp.duckHeld =
          inp.keysHeld.has('ArrowDown') ||
          inp.keysHeld.has('KeyS') ||
          inp.duckPointerIds.size > 0 ||
          gamepadPrevRef.current.duck;
      }
    };

    const onFocusLoss = () => {
      handlersRef.current.clearHeldInputs();
    };

    let lastRenderedMode: OrientationMode = orientationRef.current;
    let lastViewportKey = '';
    let lastRenderedPhase = '';
    let lastVisualKey = '';
    let glContextLost = false;

    const onVisibility = () => {
      if (document.hidden) {
        handlersRef.current.clearHeldInputs();
        audio.stopMusic();
        audio.suspend();
        const st = stateRef.current;
        if (st && st.phase === 'playing') {
          st.phase = 'paused';
          handlersRef.current.syncDomAndHud(st, true);
        }
      } else {
        // Force immediate WebGL2/2D repaint on returning to tab (fixes preserveDrawingBuffer:false blank paused canvas)
        lastVisualKey = '';
      }
    };

    const syncCanvasSize = (mode: OrientationMode) => {
      const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
      const is3D = weatherRef.current.render3D;
      const glCanvas = glCanvasRef.current;

      if (is3D) {
        const cssW = (glCanvas && glCanvas.clientWidth > 0 ? glCanvas.clientWidth : canvas.clientWidth) || window.innerWidth;
        const cssH = (glCanvas && glCanvas.clientHeight > 0 ? glCanvas.clientHeight : canvas.clientHeight) || window.innerHeight;
        const targetW = Math.max(160, Math.round(cssW * dpr));
        const targetH = Math.max(160, Math.round(cssH * dpr));
        if (glCanvas && (glCanvas.width !== targetW || glCanvas.height !== targetH)) {
          glCanvas.width = targetW;
          glCanvas.height = targetH;
        }
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        document.body.dataset.orientation = mode;
        document.body.dataset.renderMode = '3d';
        return `3d:${mode}:${targetW}x${targetH}`;
      }

      const vp = getRenderViewport(mode, window.innerWidth, window.innerHeight);
      const targetW = Math.round(vp.width * RENDER_SCALE * dpr);
      const targetH = Math.round(vp.height * RENDER_SCALE * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      document.body.dataset.orientation = mode;
      document.body.dataset.renderMode = '2d';
      return `2d:${mode}:${targetW}x${targetH}`;
    };

    const ensureGlRenderer = (): WebGL3DRenderer | null => {
      if (glContextLost) return null;
      if (glRendererRef.current && !glRendererRef.current.isContextLost()) {
        return glRendererRef.current;
      }
      if (glRendererRef.current) {
        glRendererRef.current.dispose();
        glRendererRef.current = null;
      }
      if (glInitAttemptedRef.current && !glRendererRef.current) {
        return null;
      }
      const glCanvas = glCanvasRef.current;
      if (!glCanvas) return null;
      glInitAttemptedRef.current = true;
      const created = WebGL3DRenderer.create(glCanvas);
      glRendererRef.current = created;
      return created;
    };

    const glCanvasEl = glCanvasRef.current;
    const onWebGLContextLost = (e: Event) => {
      e.preventDefault();
      glContextLost = true;
      if (glRendererRef.current) {
        glRendererRef.current.dispose();
        glRendererRef.current = null;
      }
      lastVisualKey = '';
    };
    const onWebGLContextRestored = () => {
      glContextLost = false;
      glInitAttemptedRef.current = false;
      lastVisualKey = '';
    };

    syncCanvasSize(orientationRef.current);

    const onResize = () => {
      const nextMode = detectOrientation();
      if (nextMode !== orientationRef.current) {
        orientationRef.current = nextMode;
        setOrientation(nextMode);
      }
      syncCanvasSize(nextMode);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onFocusLoss);
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    document.addEventListener('visibilitychange', onVisibility);
    glCanvasEl?.addEventListener('webglcontextlost', onWebGLContextLost);
    glCanvasEl?.addEventListener('webglcontextrestored', onWebGLContextRestored);

    let rafId = 0;
    let lastTime = performance.now();
    let persistedBest = initialBest;
    let persistedBestDist = initialBestDist;
    const persistedModeBests: Record<GameMode, number> = { ...initialModeBests };

    const pollGamepad = (st: GameState) => {
      if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return;
      let pads: (Gamepad | null)[] = [];
      try {
        pads = Array.from(navigator.getGamepads() ?? []);
      } catch {
        return;
      }
      const gp = pads.find((p): p is Gamepad => Boolean(p && p.connected));
      const prev = gamepadPrevRef.current;
      if (!gp) {
        const inp = inputRef.current;
        if (prev.jump) {
          const stillHeld =
            inp.keysHeld.has('Space') ||
            inp.keysHeld.has('ArrowUp') ||
            inp.keysHeld.has('KeyW') ||
            inp.jumpPointerIds.size > 0;
          if (!stillHeld && inp.jumpHeld) {
            inp.jumpHeld = false;
            inp.jumpReleaseQueued = true;
          }
        }
        if (prev.duck) {
          inp.duckHeld =
            inp.keysHeld.has('ArrowDown') ||
            inp.keysHeld.has('KeyS') ||
            inp.duckPointerIds.size > 0;
        }
        prev.jump = false;
        prev.duck = false;
        prev.dash = false;
        prev.pause = false;
        return;
      }
      const jumpNow = Boolean(gp.buttons[0]?.pressed || gp.buttons[12]?.pressed);
      const duckNow = Boolean(gp.buttons[1]?.pressed || gp.buttons[13]?.pressed);
      const dashNow = Boolean(gp.buttons[5]?.pressed || gp.buttons[2]?.pressed);
      const pauseNow = Boolean(gp.buttons[9]?.pressed);

      if (pauseNow && !prev.pause && !modalOpenRef.current) {
        if (st.phase === 'playing' || st.phase === 'paused') {
          handlersRef.current.handleTogglePause();
        } else if (st.phase === 'title' || st.phase === 'gameover') {
          handlersRef.current.handleStartOrRestart();
        }
      }

      if (st.phase === 'playing') {
        const inp = inputRef.current;
        if (jumpNow && !prev.jump) {
          inp.jumpHeld = true;
          inp.jumpQueued = true;
        } else if (!jumpNow && prev.jump) {
          const stillHeld =
            inp.keysHeld.has('Space') ||
            inp.keysHeld.has('ArrowUp') ||
            inp.keysHeld.has('KeyW') ||
            inp.jumpPointerIds.size > 0;
          if (!stillHeld && inp.jumpHeld) {
            inp.jumpHeld = false;
            inp.jumpReleaseQueued = true;
          }
        }
        if (duckNow && !prev.duck) {
          inp.duckHeld = true;
          inp.duckQueued = true;
        } else if (!duckNow && prev.duck) {
          inp.duckHeld =
            inp.keysHeld.has('ArrowDown') ||
            inp.keysHeld.has('KeyS') ||
            inp.duckPointerIds.size > 0;
        }
        if (dashNow && !prev.dash) {
          inp.dashQueued = true;
        }
      }

      prev.jump = jumpNow;
      prev.duck = duckNow;
      prev.dash = dashNow;
      prev.pause = pauseNow;
    };

    const renderActiveFrame = (st: GameState, mode: OrientationMode, wSettings: WeatherSettings) => {
      const cycleClock = st.phase === 'playing' ? st.runTime : st.elapsed;
      const env = {
        winterTheme: wSettings.theme === 'winter',
        christmasTheme: wSettings.theme === 'christmas',
        neonTheme: wSettings.theme === 'neon',
        plasticTheme: wSettings.theme === 'plastic',
        weatherOverride: getEffectiveWeather(wSettings),
        nightFactor: computeNightFactor(wSettings, cycleClock),
        showPhysicsVectors: physicsLabOpenRef.current,
      };
      if (wSettings.render3D) {
        const glRenderer = ensureGlRenderer();
        const glCanvas = glCanvasRef.current;
        const w = glCanvas?.width || canvas.width || window.innerWidth;
        const h = glCanvas?.height || canvas.height || window.innerHeight;
        const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
        renderGameWorld3D(glRenderer, ctx, st, mode, env, w, h, wSettings.camera3D, dpr);
      } else {
        renderGameWorld(ctx, st, mode, env, window.innerWidth, window.innerHeight);
      }
    };

    const frame = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;

      const st = stateRef.current;
      if (st) {
        pollGamepad(st);
        const mode = orientationRef.current;
        const isFrozen =
          st.phase === 'paused' || st.phase === 'gameover' || st.phase === 'perkDraft';
        const viewportKey = syncCanvasSize(mode);
        const wSettings = weatherRef.current;
        st.visualTheme = wSettings.theme;
        st.christmasTheme = wSettings.theme === 'christmas';
        const glCanvasNow = glCanvasRef.current;
        const glVisible = glCanvasNow && !glCanvasNow.classList.contains('hidden') ? 1 : 0;
        const cc = st.customCharacter;
        const customKey = cc ? `${cc.gender}:${cc.skinId}:${cc.hairId}:${cc.scarfId}:${cc.outfitId}` : '';
        const visualKey = `${wSettings.theme}:${wSettings.render3D ? 1 : 0}:${glVisible}:${wSettings.camera3D}:${wSettings.timeOfDay}:${wSettings.source}:${wSettings.manualWeather}:${st.characterId}:${customKey}:${st.hatId}:${st.capeId}:${st.petId}:${physicsLabOpenRef.current ? 1 : 0}`;
        if (!isFrozen) {
          const inp = inputRef.current;
          const inputFrame: InputFrame = {
            jumpHeld: inp.jumpHeld,
            jumpJustPressed: inp.jumpQueued,
            jumpJustReleased: inp.jumpReleaseQueued,
            duckHeld: inp.duckHeld,
            duckJustPressed: inp.duckQueued,
            dashJustPressed: inp.dashQueued,
          };
          inp.jumpQueued = false;
          inp.jumpReleaseQueued = false;
          inp.duckQueued = false;
          inp.dashQueued = false;

          const overrideWeather = getEffectiveWeather(wSettings);
          stepSimulation(st, rawDt, inputFrame, runRngRef.current, {
            targetRegime: overrideWeather ?? undefined,
            physicsEnabled: wSettings.weatherPhysicsEnabled,
            liveWindKmh: wSettings.source === 'live' ? wSettings.windSpeedKmh : null,
            livePrecipMm: wSettings.source === 'live' ? wSettings.precipitationMm : null,
          });
          audio.setBossMode(Boolean(st.boss));
          audio.setOmegaBossMode(st.boss?.kind === 'omega');
          audio.setChristmasMode(wSettings.theme === 'christmas');
          audio.setNeonMode(wSettings.theme === 'neon');
          audio.setPlasticMode(wSettings.theme === 'plastic');
          for (let i = 0; i < st.audioQueue.length; i++) {
            const ev = st.audioQueue[i];
            if (ev.type === 'stomp' || ev.type === 'dash' || ev.type === 'slam') {
              triggerHaptic('stomp');
            } else if (ev.type === 'powerup' || ev.type === 'relic' || ev.type === 'starCoin') {
              triggerHaptic('powerup');
            } else if (ev.type === 'victory') {
              triggerHaptic('mission');
            } else if (ev.type === 'hurt' || ev.type === 'shieldBreak') {
              triggerHaptic('hurt');
            } else if (ev.type === 'zoneUp') {
              audio.setBiome(st.zoneIndex);
            }
          }
          audio.playEvents(st.audioQueue);

          if (st.bestScore > persistedBest) {
            persistedBest = st.bestScore;
            saveBestScore(persistedBest);
          }
          if (st.bestDistance > persistedBestDist) {
            persistedBestDist = st.bestDistance;
            saveBestDistance(persistedBestDist);
          }
          const activeModeBest = st.modeBestScores[st.gameMode] ?? 0;
          if (activeModeBest > (persistedModeBests[st.gameMode] ?? 0)) {
            persistedModeBests[st.gameMode] = activeModeBest;
            const snapshot = { ...persistedModeBests };
            saveModeBestScores(snapshot);
            setModeBestScores(snapshot);
          }

          renderActiveFrame(st, mode, wSettings);
          lastRenderedPhase = st.phase;
          lastRenderedMode = mode;
          lastViewportKey = viewportKey;
          lastVisualKey = visualKey;
          handlersRef.current.syncDomAndHud(st);
        } else if (
          lastRenderedPhase !== st.phase ||
          lastRenderedMode !== mode ||
          lastViewportKey !== viewportKey ||
          lastVisualKey !== visualKey
        ) {
          renderActiveFrame(st, mode, wSettings);
          lastRenderedPhase = st.phase;
          lastRenderedMode = mode;
          lastViewportKey = viewportKey;
          lastVisualKey = visualKey;
          handlersRef.current.syncDomAndHud(st);
        }
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onFocusLoss);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      glCanvasEl?.removeEventListener('webglcontextlost', onWebGLContextLost);
      glCanvasEl?.removeEventListener('webglcontextrestored', onWebGLContextRestored);
      glRendererRef.current?.dispose();
      glRendererRef.current = null;
      glInitAttemptedRef.current = false;
      audio.dispose();
    };
  }, []);

  // Touch & pointer canvas tap-to-jump with pointer-ID isolation for multi-touch play
  const handleTouchJumpStart = useCallback((pointerId: number) => {
    audioRef.current?.unlock();
    const st = stateRef.current;
    if (!st || st.phase !== 'playing') return;
    const inp = inputRef.current;
    inp.jumpPointerIds.add(pointerId);
    inp.jumpHeld = true;
    inp.jumpQueued = true;
  }, []);

  const handleTouchJumpEnd = useCallback((pointerId: number) => {
    const inp = inputRef.current;
    inp.jumpPointerIds.delete(pointerId);
    const stillHeld =
      inp.jumpPointerIds.size > 0 ||
      inp.keysHeld.has('Space') ||
      inp.keysHeld.has('ArrowUp') ||
      inp.keysHeld.has('KeyW') ||
      gamepadPrevRef.current.jump;
    if (!stillHeld && inp.jumpHeld) {
      inp.jumpHeld = false;
      inp.jumpReleaseQueued = true;
    }
  }, []);

  const handleTouchDuckStart = useCallback((pointerId: number) => {
    audioRef.current?.unlock();
    const st = stateRef.current;
    if (!st || st.phase !== 'playing') return;
    const inp = inputRef.current;
    inp.duckPointerIds.add(pointerId);
    inp.duckHeld = true;
    inp.duckQueued = true;
  }, []);

  const handleTouchDuckEnd = useCallback((pointerId: number) => {
    const inp = inputRef.current;
    inp.duckPointerIds.delete(pointerId);
    inp.duckHeld =
      inp.duckPointerIds.size > 0 ||
      inp.keysHeld.has('ArrowDown') ||
      inp.keysHeld.has('KeyS') ||
      gamepadPrevRef.current.duck;
  }, []);

  const handleTouchDash = useCallback(() => {
    audioRef.current?.unlock();
    const st = stateRef.current;
    if (!st || st.phase !== 'playing') return;
    inputRef.current.dashQueued = true;
  }, []);

  const handleCanvasPointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (e.button !== 0) return;
      const st = stateRef.current;
      if (!st || st.phase !== 'playing') return;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic pointer capture rejections
      }
      canvasSwipeRef.current.set(e.pointerId, {
        startX: e.clientX,
        startY: e.clientY,
        swipedRight: false,
        swipedDown: false,
      });
      handleTouchJumpStart(e.pointerId);
    },
    [handleTouchJumpStart],
  );

  const handleCanvasPointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const entry = canvasSwipeRef.current.get(e.pointerId);
      if (!entry) return;
      const st = stateRef.current;
      if (!st || st.phase !== 'playing') return;
      const dx = e.clientX - entry.startX;
      const dy = e.clientY - entry.startY;
      // Swipe-Right -> Air Dash (works even when touch buttons are hidden!)
      if (!entry.swipedRight && dx > 36 && dx > Math.abs(dy) * 1.4) {
        entry.swipedRight = true;
        handleTouchDash();
      } else if (!entry.swipedDown && dy > 36 && dy > Math.abs(dx) * 1.4) {
        entry.swipedDown = true;
        handleTouchJumpEnd(e.pointerId);
        handleTouchDuckStart(e.pointerId);
      }
    },
    [handleTouchDash, handleTouchDuckStart, handleTouchJumpEnd],
  );

  const handleCanvasPointerUp = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      canvasSwipeRef.current.delete(e.pointerId);
      handleTouchJumpEnd(e.pointerId);
      handleTouchDuckEnd(e.pointerId);
    },
    [handleTouchDuckEnd, handleTouchJumpEnd],
  );

  const handleWeatherChange = useCallback((next: WeatherSettings) => {
    weatherRef.current = next;
    setWeather(next);
    saveWeatherSettings(next);
    const isXmas = next.theme === 'christmas';
    const isNeon = next.theme === 'neon';
    const isPlastic = next.theme === 'plastic';
    if (stateRef.current) {
      stateRef.current.visualTheme = next.theme;
      stateRef.current.christmasTheme = isXmas;
    }
    audioRef.current?.setChristmasMode(isXmas);
    audioRef.current?.setNeonMode(isNeon);
    audioRef.current?.setPlasticMode(isPlastic);
  }, []);

  // Preload 16-bit pixel-art world backdrops & silently refresh live weather if stale
  useEffect(() => {
    preloadBackdrops();
    const w = weatherRef.current;
    if (w.source !== 'live' || w.latitude === null || w.longitude === null) return;
    const isStale = !w.lastSyncedAt || Date.now() - w.lastSyncedAt > 15 * 60 * 1000;
    if (!isStale) return;
    const targetLat = w.latitude;
    const targetLon = w.longitude;
    const ctrl = new AbortController();
    fetchLiveWeather(targetLat, targetLon, ctrl.signal)
      .then((live) => {
        if (ctrl.signal.aborted) return;
        const curr = weatherRef.current;
        if (curr.source !== 'live' || curr.latitude !== targetLat || curr.longitude !== targetLon) {
          return;
        }
        const next: WeatherSettings = {
          ...curr,
          liveWeather: live.weather,
          liveIsDay: live.isDay,
          temperatureC: live.temperatureC,
          windSpeedKmh: live.windSpeedKmh,
          precipitationMm: live.precipitationMm,
          lastSyncedAt: Date.now(),
        };
        weatherRef.current = next;
        setWeather(next);
        saveWeatherSettings(next);
      })
      .catch(() => {
        // Keep last cached weather offline
      });
    return () => {
      ctrl.abort();
    };
  }, []);

  const completedMissions = daily.missions.filter((m) => m.completed).length;
  const odysseyTotalStars = getTotalOdysseyStars(odysseyProgress);
  const recordedGhostCode =
    hud.phase === 'paused' || hud.phase === 'gameover'
      ? (hud.finalRun?.ghostCode ??
        (stateRef.current &&
        (stateRef.current.ghostRecordedFrames.length > 0 || stateRef.current.distance > 0)
          ? encodeGhostCode(buildRecordedGhost(stateRef.current))
          : null))
      : null;
  const hasUnclaimedTrophy = achievements.unlockedIds.some(
    (id) => !achievements.claimedIds.includes(id),
  );
  const armedBoosterCount = shop.armedBoosters.filter(
    (b) => (shop.boosters[b] ?? 0) > 0,
  ).length;
  const effectiveWeather = getEffectiveWeather(weather);
  const weatherLabel =
    weather.source === 'live' && weather.liveWeather
      ? `${getWeatherEmoji(weather.liveWeather)} ${
          weather.temperatureC !== null ? `${weather.temperatureC}°C` : 'LIVE'
        }`
      : weather.source === 'manual'
        ? `${getWeatherEmoji(weather.manualWeather)} ${weather.manualWeather.toUpperCase()}`
        : weather.theme === 'plastic'
          ? '🧱 PLASTIC'
          : weather.theme === 'neon'
            ? '⚡ NEON'
            : weather.theme === 'christmas'
              ? '🎄 XMAS'
              : weather.theme === 'winter'
                ? '❄️ WINTER'
                : `${getWeatherEmoji(effectiveWeather ?? 'clear')} WX`;

  return (
    <main
      className="relative w-full h-dvh overflow-hidden bg-[#111324]"
      data-orientation={orientation}
      data-theme={weather.theme}
      data-render-3d={weather.render3D ? 'true' : 'false'}
    >
      {/* Aspect-matched full-bleed pixel / WebGL2 3D canvas stack */}
      <div className="fixed inset-0 flex items-center justify-center bg-[#111324]">
        <canvas
          ref={glCanvasRef}
          data-testid="game-canvas-3d"
          aria-hidden="true"
          className={`absolute inset-0 w-full h-full object-fill pointer-events-none select-none ${
            weather.render3D ? 'block' : 'hidden'
          }`}
        />
        <canvas
          ref={canvasRef}
          data-testid="game-canvas"
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
          onPointerCancel={handleCanvasPointerUp}
          onLostPointerCapture={handleCanvasPointerUp}
          className="relative w-full h-full object-fill touch-none select-none"
        />
      </div>

      {hud.phase === 'title' && (
        <TitleOverlay
          bestScore={hud.bestScore}
          modeBestScores={modeBestScores}
          muted={muted}
          jukeboxTrack={jukeboxTrack}
          characterId={hud.characterId}
          customCharacter={creator.config}
          unlockedCharacters={shop.unlockedCharacters}
          coinsBank={shop.coinsBank}
          armedBoosterCount={armedBoosterCount}
          orientation={orientation}
          streakDays={daily.streakDays}
          hasUnclaimedDaily={!daily.claimedToday}
          hasUnclaimedTrophy={hasUnclaimedTrophy}
          completedMissions={completedMissions}
          totalMissions={daily.missions.length}
          odysseyTotalStars={odysseyTotalStars}
          weatherLabel={weatherLabel}
          render3D={weather.render3D}
          camera3D={weather.camera3D}
          gameMode={gameMode}
          onSelectCharacter={handleSelectCharacter}
          onBuyHero={handleBuyHero}
          onSelectGameMode={handleSelectGameMode}
          onSelectJukeboxTrack={handleSelectJukeboxTrack}
          onStartChallenge={handleStartChallenge}
          onStartGhost={handleStartGhost}
          onOpenWorldMap={() => openHub('play')}
          onOpenDaily={() => openHub('play')}
          onOpenShop={handleOpenShop}
          onOpenTrophy={() => openHub('heroes')}
          onOpenCreator={() => setCreatorOpen(true)}
          onOpenWeather={() => openHub('weather')}
          onToggle3D={handleToggle3D}
          onCycleCamera3D={handleCycleCamera3D}
          onStart={handleStartOrRestart}
          onToggleMute={handleToggleMute}
        />
      )}

      {hud.phase !== 'title' && (
        <GameHud
          hud={hud}
          muted={muted}
          orientation={orientation}
          showTouchControls={showTouchControls}
          physicsLabOpen={physicsLabOpen}
          render3D={weather.render3D}
          camera3D={weather.camera3D}
          onToggle3D={handleToggle3D}
          onCycleCamera3D={handleCycleCamera3D}
          onTogglePhysicsLab={handleTogglePhysicsLab}
          onToggleMute={handleToggleMute}
          onTogglePause={handleTogglePause}
          onRestart={handleStartOrRestart}
          onTouchJumpStart={handleTouchJumpStart}
          onTouchJumpEnd={handleTouchJumpEnd}
          onTouchDuckStart={handleTouchDuckStart}
          onTouchDuckEnd={handleTouchDuckEnd}
          onTouchDash={handleTouchDash}
        />
      )}

      <ModalErrorBoundary
        onReset={() => {
          setHubOpen(false);
          setCreatorOpen(false);
          setRunCardOpen(false);
        }}
      >
        <Suspense fallback={null}>
        {hud.phase === 'perkDraft' && (
          <PerkDraftModal
            choices={hud.pendingRelicChoices}
            activeRelics={hud.activeRelics}
            onSelect={handleSelectRelic}
          />
        )}

        {(hud.phase === 'paused' || hud.phase === 'gameover') && (
          <StatusModal
            hud={hud}
            challengeSeed={
              stateRef.current?.challengeSeed ??
              (stateRef.current && stateRef.current.ghostSeed > 0
                ? stateRef.current.ghostSeed
                : null)
            }
            recordedGhostCode={recordedGhostCode}
            jukeboxTrack={jukeboxTrack}
            customCharacter={creator.config}
            hatId={shop.activeHat}
            capeId={shop.activeCape}
            petId={shop.activePet}
            hasGoldenTouch={shop.equippedGadgets.includes('goldenTouch')}
            showTouchControls={showTouchControls}
            onToggleTouchControls={handleToggleTouchControls}
            onSelectJukeboxTrack={handleSelectJukeboxTrack}
            newlyCompletedMissions={newlyCompletedMissions}
            newlyUnlockedCosmetics={newlyUnlockedCosmetics}
            newlyUnlockedTrophies={newlyUnlockedTrophies}
            completedMissions={completedMissions}
            totalMissions={daily.missions.length}
            runCardOpen={runCardOpen}
            onRunCardOpenChange={setRunCardOpen}
            onOpenDaily={() => openHub('play')}
            onOpenTrophy={() => openHub('heroes')}
            onOpenWorldMap={() => openHub('play')}
            onNextOdysseyStage={handleNextOdysseyStage}
            onResume={handleTogglePause}
            onRestart={handleStartOrRestart}
            onTitle={handleReturnToTitle}
          />
        )}

        {hubOpen && (
          <CommandHubModal
            open={hubOpen}
            activeTab={hubTab}
            onTabChange={setHubTab}
            onClose={() => setHubOpen(false)}
            gameMode={gameMode}
            onSelectGameMode={handleSelectGameMode}
            odysseyProgress={odysseyProgress}
            odysseyRemix={odysseyRemix}
            onToggleOdysseyRemix={setOdysseyRemix}
            onSelectOdysseyStage={(stage) => handleStartOdysseyStage(stage, odysseyRemix)}
            daily={daily}
            onClaimDaily={handleClaimDaily}
            shop={shop}
            activeCharacterId={hud.characterId}
            customCharacter={creator.config}
            onSelectHero={handleSelectCharacter}
            onBuyHero={handleBuyHero}
            onOpenCreator={() => setCreatorOpen(true)}
            onBuyUpgrade={handleBuyUpgrade}
            onSelectHat={handleSelectHat}
            onSelectCape={handleSelectCape}
            onSelectPet={handleSelectPet}
            onSelectTrail={handleSelectTrail}
            onBuyOrToggleGadget={handleBuyOrToggleGadget}
            achievements={achievements}
            onClaimAchievement={handleClaimAchievement}
            weather={weather}
            onWeatherChange={handleWeatherChange}
            jukeboxTrack={jukeboxTrack}
            onSelectJukeboxTrack={handleSelectJukeboxTrack}
          />
        )}

        {creatorOpen && (
          <CreatorModal
            open={creatorOpen}
            config={creator.config}
            stats={creator.stats}
            shop={shop}
            onChange={handleCreatorChange}
            onSaveAndUse={handleSaveCustomHero}
            onClose={() => setCreatorOpen(false)}
          />
        )}
        </Suspense>
      </ModalErrorBoundary>
    </main>
  );
}
