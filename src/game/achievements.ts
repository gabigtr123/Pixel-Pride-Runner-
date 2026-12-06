import type { ShopState } from './shop';

export interface AchievementDef {
  id: string;
  title: string;
  desc: string;
  icon: string;
  rewardCoins: number;
}

export interface TrophyCareerStats {
  totalRuns: number;
  totalDistance: number;
  totalCoins: number;
  totalStomps: number;
  bossesDefeated: number;
  bestScore: number;
  bestLevel: number;
  hardcoreRuns: number;
  stormRuns: number;
  winterRuns: number;
  christmasRuns: number;
  krampusDefeated: number;
  bestRunRelics: number;
  totalDashes: number;
  totalSlamKos: number;
  totalGrindMeters: number;
  totalWindGustsSurvived: number;
  krakenDefeated: number;
  automatonDefeated: number;
  omegaDefeated: number;
  bestOdysseyStars: number;
  ghostsBeaten: number;
}

export interface AchievementsStorageState {
  unlockedIds: string[];
  claimedIds: string[];
  stats: TrophyCareerStats;
}

export const ACHIEVEMENTS_STORAGE_KEY = 'pixel_stride_achievements_v1';

export const ACHIEVEMENTS_CATALOG: AchievementDef[] = [
  {
    id: 'first_boss',
    title: 'BOSS SLAYER',
    desc: 'Defeat your first Mini-Boss',
    icon: '🐉',
    rewardCoins: 80,
  },
  {
    id: 'boss_master',
    title: 'BOSS HUNTER',
    desc: 'Defeat 5 Mini-Bosses total',
    icon: '⚔️',
    rewardCoins: 200,
  },
  {
    id: 'level_4',
    title: 'WORLD TRAVELER',
    desc: 'Reach Level 4 (Crystal Peaks)',
    icon: '🌍',
    rewardCoins: 150,
  },
  {
    id: 'storm_chaser',
    title: 'STORM CHASER',
    desc: 'Complete a run during Rain or Storm',
    icon: '⛈️',
    rewardCoins: 50,
  },
  {
    id: 'winter_runner',
    title: 'WINTER SPIRIT',
    desc: 'Complete a run in Winter Theme',
    icon: '❄️',
    rewardCoins: 50,
  },
  {
    id: 'holiday_hero',
    title: 'HOLIDAY HERO',
    desc: 'Defeat Frost Krampus or score 1,500+ in Christmas Theme',
    icon: '🎄',
    rewardCoins: 150,
  },
  {
    id: 'fashion_icon',
    title: 'FASHION ICON',
    desc: 'Equip both a Hat and a Cape/Wings',
    icon: '👑',
    rewardCoins: 75,
  },
  {
    id: 'gadget_master',
    title: 'TECH GENIUS',
    desc: 'Unlock the 3rd Extra Gadget Slot',
    icon: '🛠️',
    rewardCoins: 120,
  },
  {
    id: 'pet_lover',
    title: 'BEST FRIEND',
    desc: 'Adopt any Pet Companion in Shop',
    icon: '🦊',
    rewardCoins: 80,
  },
  {
    id: 'hardcore_survivor',
    title: 'NO FEAR',
    desc: 'Score 1,500+ in Hardcore mode',
    icon: '💀',
    rewardCoins: 120,
  },
  {
    id: 'stomp_hunter',
    title: 'STOMP KING',
    desc: 'Stomp 30 enemies total',
    icon: '🥾',
    rewardCoins: 70,
  },
  {
    id: 'marathon_runner',
    title: 'MARATHONER',
    desc: 'Run 3,000m total distance',
    icon: '🏃',
    rewardCoins: 100,
  },
  {
    id: 'high_roller',
    title: 'ARCADE LEGEND',
    desc: 'Score 10,000+ in a single run',
    icon: '🏆',
    rewardCoins: 150,
  },
  {
    id: 'relicHunter',
    title: 'RELIC HUNTER',
    desc: 'Collect 3 Relics in a single run',
    icon: '💎',
    rewardCoins: 100,
  },
  {
    id: 'airDasher',
    title: 'AIR DASHER',
    desc: 'Perform 10 Air Dashes total',
    icon: '⚡',
    rewardCoins: 80,
  },
  {
    id: 'slamMaster',
    title: 'SLAM MASTER',
    desc: 'KO 3 enemies with Ground Slam',
    icon: '💥',
    rewardCoins: 100,
  },
  {
    id: 'atlantisDiver',
    title: 'ATLANTIS DIVER',
    desc: 'Reach World 6 (Sunken Atlantis)',
    icon: '🌊',
    rewardCoins: 140,
  },
  {
    id: 'railGrinder',
    title: 'RAIL GRINDER',
    desc: 'Grind 150m on Zip-Rails total',
    icon: '🛤️',
    rewardCoins: 120,
  },
  {
    id: 'windWalker',
    title: 'WIND WALKER',
    desc: 'Survive 5 Astral Wind Gusts',
    icon: '💨',
    rewardCoins: 120,
  },
  {
    id: 'krakenSlayer',
    title: 'KRAKEN SLAYER',
    desc: 'Defeat the Abyss Kraken',
    icon: '🐙',
    rewardCoins: 180,
  },
  {
    id: 'chronoBreaker',
    title: 'CHRONO BREAKER',
    desc: 'Defeat the Chrono Automaton',
    icon: '⚙️',
    rewardCoins: 200,
  },
  {
    id: 'omegaVanquisher',
    title: 'OMEGA VANQUISHER',
    desc: 'Defeat Omega Eclipse (Final Boss)',
    icon: '👑',
    rewardCoins: 350,
  },
  {
    id: 'odysseyMaster',
    title: 'ODYSSEY MASTER',
    desc: 'Earn 18+ Odyssey Campaign Stars',
    icon: '🌟',
    rewardCoins: 300,
  },
  {
    id: 'ghostRacer',
    title: 'GHOST RACER',
    desc: 'Beat an Offline Ghost Replay',
    icon: '👻',
    rewardCoins: 150,
  },
];

export function createDefaultTrophyStats(): TrophyCareerStats {
  return {
    totalRuns: 0,
    totalDistance: 0,
    totalCoins: 0,
    totalStomps: 0,
    bossesDefeated: 0,
    bestScore: 0,
    bestLevel: 1,
    hardcoreRuns: 0,
    stormRuns: 0,
    winterRuns: 0,
    christmasRuns: 0,
    krampusDefeated: 0,
    bestRunRelics: 0,
    totalDashes: 0,
    totalSlamKos: 0,
    totalGrindMeters: 0,
    totalWindGustsSurvived: 0,
    krakenDefeated: 0,
    automatonDefeated: 0,
    omegaDefeated: 0,
    bestOdysseyStars: 0,
    ghostsBeaten: 0,
  };
}

export function createDefaultAchievementsState(): AchievementsStorageState {
  return {
    unlockedIds: [],
    claimedIds: [],
    stats: createDefaultTrophyStats(),
  };
}

export function evaluateAchievements(
  current: AchievementsStorageState,
  shop: ShopState,
  lastRun?: {
    score: number;
    distance: number;
    coins: number;
    stomps: number;
    level: number;
    bossesDefeated: number;
    isHardcore: boolean;
    isStormOrRain: boolean;
    isWinter: boolean;
    isChristmas?: boolean;
    krampusDefeated?: boolean;
    relicsCollected?: number;
    dashes?: number;
    slamKos?: number;
    grindMeters?: number;
    windGustsSurvived?: number;
    krakenDefeated?: boolean;
    automatonDefeated?: boolean;
    omegaDefeated?: boolean;
    odysseyTotalStars?: number;
    ghostBeaten?: boolean;
  },
): { next: AchievementsStorageState; newlyUnlocked: AchievementDef[] } {
  const stats: TrophyCareerStats = lastRun
    ? {
        totalRuns: current.stats.totalRuns + 1,
        totalDistance: current.stats.totalDistance + Math.max(0, Math.round(lastRun.distance)),
        totalCoins: current.stats.totalCoins + Math.max(0, Math.round(lastRun.coins)),
        totalStomps: current.stats.totalStomps + Math.max(0, Math.round(lastRun.stomps)),
        bossesDefeated: current.stats.bossesDefeated + Math.max(0, Math.round(lastRun.bossesDefeated)),
        bestScore: Math.max(current.stats.bestScore, Math.round(lastRun.score)),
        bestLevel: Math.max(current.stats.bestLevel, lastRun.level),
        hardcoreRuns:
          current.stats.hardcoreRuns + (lastRun.isHardcore && lastRun.score >= 1500 ? 1 : 0),
        stormRuns: current.stats.stormRuns + (lastRun.isStormOrRain ? 1 : 0),
        winterRuns: current.stats.winterRuns + (lastRun.isWinter ? 1 : 0),
        christmasRuns:
          current.stats.christmasRuns + (lastRun.isChristmas && lastRun.score >= 1500 ? 1 : 0),
        krampusDefeated: current.stats.krampusDefeated + (lastRun.krampusDefeated ? 1 : 0),
        bestRunRelics: Math.max(
          current.stats.bestRunRelics ?? 0,
          Math.max(0, Math.round(lastRun.relicsCollected ?? 0)),
        ),
        totalDashes: (current.stats.totalDashes ?? 0) + Math.max(0, Math.round(lastRun.dashes ?? 0)),
        totalSlamKos: (current.stats.totalSlamKos ?? 0) + Math.max(0, Math.round(lastRun.slamKos ?? 0)),
        totalGrindMeters:
          (current.stats.totalGrindMeters ?? 0) + Math.max(0, Math.round(lastRun.grindMeters ?? 0)),
        totalWindGustsSurvived:
          (current.stats.totalWindGustsSurvived ?? 0) +
          Math.max(0, Math.round(lastRun.windGustsSurvived ?? 0)),
        krakenDefeated: (current.stats.krakenDefeated ?? 0) + (lastRun.krakenDefeated ? 1 : 0),
        automatonDefeated:
          (current.stats.automatonDefeated ?? 0) + (lastRun.automatonDefeated ? 1 : 0),
        omegaDefeated: (current.stats.omegaDefeated ?? 0) + (lastRun.omegaDefeated ? 1 : 0),
        bestOdysseyStars: Math.max(
          current.stats.bestOdysseyStars ?? 0,
          Math.max(0, Math.round(lastRun.odysseyTotalStars ?? 0)),
        ),
        ghostsBeaten: (current.stats.ghostsBeaten ?? 0) + (lastRun.ghostBeaten ? 1 : 0),
      }
    : current.stats;

  const unlockedSet = new Set(current.unlockedIds);
  const newlyUnlocked: AchievementDef[] = [];

  const check = (id: string, condition: boolean) => {
    if (condition && !unlockedSet.has(id)) {
      unlockedSet.add(id);
      const def = ACHIEVEMENTS_CATALOG.find((a) => a.id === id);
      if (def) newlyUnlocked.push(def);
    }
  };

  check('first_boss', stats.bossesDefeated >= 1);
  check('boss_master', stats.bossesDefeated >= 5);
  check('level_4', stats.bestLevel >= 4);
  check('storm_chaser', stats.stormRuns >= 1);
  check('winter_runner', stats.winterRuns >= 1);
  check('holiday_hero', stats.krampusDefeated >= 1 || stats.christmasRuns >= 1);
  check('fashion_icon', shop.activeHat !== 'none' && shop.activeCape !== 'none');
  check('gadget_master', shop.extraGadgetSlot);
  check('pet_lover', shop.unlockedPets.some((p) => p !== 'none'));
  check('hardcore_survivor', stats.hardcoreRuns >= 1);
  check('stomp_hunter', stats.totalStomps >= 30);
  check('marathon_runner', stats.totalDistance >= 3000);
  check('high_roller', stats.bestScore >= 10000);
  check('relicHunter', (stats.bestRunRelics ?? 0) >= 3);
  check('airDasher', (stats.totalDashes ?? 0) >= 10);
  check('slamMaster', (stats.totalSlamKos ?? 0) >= 3);
  check('atlantisDiver', stats.bestLevel >= 6);
  check('railGrinder', (stats.totalGrindMeters ?? 0) >= 150);
  check('windWalker', (stats.totalWindGustsSurvived ?? 0) >= 5);
  check('krakenSlayer', (stats.krakenDefeated ?? 0) >= 1);
  check('chronoBreaker', (stats.automatonDefeated ?? 0) >= 1);
  check('omegaVanquisher', (stats.omegaDefeated ?? 0) >= 1);
  check('odysseyMaster', (stats.bestOdysseyStars ?? 0) >= 18);
  check('ghostRacer', (stats.ghostsBeaten ?? 0) >= 1);

  if (!lastRun && newlyUnlocked.length === 0) {
    return { next: current, newlyUnlocked };
  }

  return {
    next: {
      ...current,
      unlockedIds: Array.from(unlockedSet),
      stats,
    },
    newlyUnlocked,
  };
}

export function claimAchievementReward(
  state: AchievementsStorageState,
  id: string,
): { next: AchievementsStorageState; rewardCoins: number } {
  if (!state.unlockedIds.includes(id) || state.claimedIds.includes(id)) {
    return { next: state, rewardCoins: 0 };
  }
  const def = ACHIEVEMENTS_CATALOG.find((a) => a.id === id);
  if (!def) return { next: state, rewardCoins: 0 };
  return {
    next: {
      ...state,
      claimedIds: [...state.claimedIds, id],
    },
    rewardCoins: def.rewardCoins,
  };
}

function safeTrophyInt(value: unknown, min = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(min, Math.round(value)) : min;
}

export function loadAchievementsState(): AchievementsStorageState {
  try {
    const raw = window.localStorage.getItem(ACHIEVEMENTS_STORAGE_KEY);
    if (!raw) return createDefaultAchievementsState();
    const parsed = JSON.parse(raw) as Partial<AchievementsStorageState>;
    const validIds = new Set(ACHIEVEMENTS_CATALOG.map((a) => a.id));
    const unlockedIds = Array.isArray(parsed.unlockedIds)
      ? Array.from(new Set(parsed.unlockedIds.filter((id) => validIds.has(id))))
      : [];
    const unlockedSet = new Set(unlockedIds);
    return {
      unlockedIds,
      claimedIds: Array.isArray(parsed.claimedIds)
        ? Array.from(new Set(parsed.claimedIds.filter((id) => unlockedSet.has(id))))
        : [],
      stats: {
        totalRuns: safeTrophyInt(parsed.stats?.totalRuns, 0),
        totalDistance: safeTrophyInt(parsed.stats?.totalDistance, 0),
        totalCoins: safeTrophyInt(parsed.stats?.totalCoins, 0),
        totalStomps: safeTrophyInt(parsed.stats?.totalStomps, 0),
        bossesDefeated: safeTrophyInt(parsed.stats?.bossesDefeated, 0),
        bestScore: safeTrophyInt(parsed.stats?.bestScore, 0),
        bestLevel: safeTrophyInt(parsed.stats?.bestLevel, 1),
        hardcoreRuns: safeTrophyInt(parsed.stats?.hardcoreRuns, 0),
        stormRuns: safeTrophyInt(parsed.stats?.stormRuns, 0),
        winterRuns: safeTrophyInt(parsed.stats?.winterRuns, 0),
        christmasRuns: safeTrophyInt(parsed.stats?.christmasRuns, 0),
        krampusDefeated: safeTrophyInt(parsed.stats?.krampusDefeated, 0),
        bestRunRelics: safeTrophyInt(parsed.stats?.bestRunRelics, 0),
        totalDashes: safeTrophyInt(parsed.stats?.totalDashes, 0),
        totalSlamKos: safeTrophyInt(parsed.stats?.totalSlamKos, 0),
        totalGrindMeters: safeTrophyInt(parsed.stats?.totalGrindMeters, 0),
        totalWindGustsSurvived: safeTrophyInt(parsed.stats?.totalWindGustsSurvived, 0),
        krakenDefeated: safeTrophyInt(parsed.stats?.krakenDefeated, 0),
        automatonDefeated: safeTrophyInt(parsed.stats?.automatonDefeated, 0),
        omegaDefeated: safeTrophyInt(parsed.stats?.omegaDefeated, 0),
        bestOdysseyStars: safeTrophyInt(parsed.stats?.bestOdysseyStars, 0),
        ghostsBeaten: safeTrophyInt(parsed.stats?.ghostsBeaten, 0),
      },
    };
  } catch {
    return createDefaultAchievementsState();
  }
}

export function saveAchievementsState(state: AchievementsStorageState): void {
  try {
    window.localStorage.setItem(ACHIEVEMENTS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage failures
  }
}
