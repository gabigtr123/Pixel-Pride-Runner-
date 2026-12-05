export type RelicId =
  | 'vampiricBoots'
  | 'chainLightning'
  | 'zeroGThrusters'
  | 'midasMagnet'
  | 'glassCannon'
  | 'chronoShield'
  | 'bouncySole'
  | 'closeCallKing'
  | 'petOverclock'
  | 'shockwaveSlam'
  | 'comboKeeper'
  | 'luckyClover';

export interface RelicDef {
  id: RelicId;
  name: string;
  shortDesc: string;
  icon: string;
  badge: string;
  accentColor: string;
}

export const RELIC_CATALOG: readonly RelicDef[] = [
  {
    id: 'vampiricBoots',
    name: 'VAMPIRIC BOOTS',
    shortDesc: 'Every 5th stomp heals +1 HP or grants Shield',
    icon: '🥾',
    badge: 'VB',
    accentColor: '#FF5874',
  },
  {
    id: 'chainLightning',
    name: 'CHAIN LIGHTNING',
    shortDesc: 'Stomps zap 1 nearby hazard (+60 ZAP!)',
    icon: '⚡',
    badge: 'CL',
    accentColor: '#58E8FF',
  },
  {
    id: 'zeroGThrusters',
    name: 'ZERO-G THRUSTERS',
    shortDesc: '-40% Air Dash cooldown + end shockwave',
    icon: '🚀',
    badge: 'ZG',
    accentColor: '#78F0FF',
  },
  {
    id: 'midasMagnet',
    name: 'MIDAS MAGNET',
    shortDesc: '+50px magnet pull & +35% coin points',
    icon: '🧲',
    badge: 'MM',
    accentColor: '#FFE05C',
  },
  {
    id: 'glassCannon',
    name: 'GLASS CANNON',
    shortDesc: '-1 Max HP, +50% score & 2x boss stomp DMG',
    icon: '💥',
    badge: 'GC',
    accentColor: '#FF7038',
  },
  {
    id: 'chronoShield',
    name: 'CHRONO SHIELD',
    shortDesc: 'Shield break grants 3s Slow-Mo & clears orbs',
    icon: '⏳',
    badge: 'CS',
    accentColor: '#78C8FF',
  },
  {
    id: 'bouncySole',
    name: 'BOUNCY SOLE',
    shortDesc: '+14% jump height & +30% Spring Pad launch',
    icon: '🦘',
    badge: 'BS',
    accentColor: '#78F0A8',
  },
  {
    id: 'closeCallKing',
    name: 'CLOSE CALL KING',
    shortDesc: '+6px Close Call window & 2x Close Call bonus',
    icon: '👑',
    badge: 'CK',
    accentColor: '#FFE868',
  },
  {
    id: 'petOverclock',
    name: 'PET OVERCLOCK',
    shortDesc: 'Pet cooldowns -35%, Fox +30%, Owl +13%',
    icon: '🔋',
    badge: 'PO',
    accentColor: '#C878FF',
  },
  {
    id: 'shockwaveSlam',
    name: 'SHOCKWAVE SLAM',
    shortDesc: '2x Ground Slam radius & clears boss orbs',
    icon: '🌊',
    badge: 'SS',
    accentColor: '#FF9838',
  },
  {
    id: 'comboKeeper',
    name: 'COMBO KEEPER',
    shortDesc: '+2s combo duration & keep half combo on hit',
    icon: '🔥',
    badge: 'KP',
    accentColor: '#FF6898',
  },
  {
    id: 'luckyClover',
    name: 'LUCKY CLOVER',
    shortDesc: '1.8x Power-Up & Gift Box spawn chance',
    icon: '🍀',
    badge: 'LC',
    accentColor: '#48E088',
  },
] as const;

const RELIC_MAP: Record<RelicId, RelicDef> = RELIC_CATALOG.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<RelicId, RelicDef>,
);

export function getRelicDef(id: RelicId): RelicDef {
  return RELIC_MAP[id];
}

export function hasRelic(
  state: { activeRelics: readonly RelicId[] },
  id: RelicId,
): boolean {
  return state.activeRelics.includes(id);
}

/**
 * Deterministically roll up to `count` unique Relic choices not yet owned,
 * using the supplied PRNG (e.g., seeded run RNG or Math.random).
 */
export function rollRelicChoices(
  rng: () => number,
  owned: readonly RelicId[] | ReadonlySet<RelicId>,
  count = 3,
): RelicId[] {
  const ownedSet = owned instanceof Set ? owned : new Set<RelicId>(owned);
  const pool: RelicId[] = [];
  for (let i = 0; i < RELIC_CATALOG.length; i++) {
    const id = RELIC_CATALOG[i].id;
    if (!ownedSet.has(id)) {
      pool.push(id);
    }
  }
  const target = Math.max(0, Math.min(count, pool.length));
  const picks: RelicId[] = [];
  for (let i = 0; i < target; i++) {
    const raw = rng();
    const clamped = Number.isFinite(raw) ? Math.min(0.9999999, Math.max(0, raw)) : 0;
    const j = i + Math.floor(clamped * (pool.length - i));
    const chosen = pool[j];
    pool[j] = pool[i];
    pool[i] = chosen;
    picks.push(chosen);
  }
  return picks;
}
