import type { RelicDef, RelicId } from './types.ts';

export const FIXED_DT = 1 / 60;

// Tight Dead Cells / Hollow Knight platformer physics
export const GRAVITY = 36.0;
export const FALL_GRAVITY_MULT = 1.38;
export const MAX_FALL_SPEED = -22.0;
export const WALL_SLIDE_MAX_FALL = -3.6;

export const PLAYER_W = 0.68;
export const PLAYER_H = 1.62;
export const PLAYER_SPEED = 8.8;
export const GROUND_ACCEL = 78.0;
export const GROUND_DECEL = 86.0;
export const AIR_ACCEL = 52.0;
export const AIR_DECEL = 26.0;

export const JUMP_VEL = 13.6;
export const DOUBLE_JUMP_VEL = 12.6;
export const WALL_JUMP_VX = 9.4;
export const WALL_JUMP_VY = 13.2;
export const COYOTE_TIME = 0.11;
export const JUMP_BUFFER_TIME = 0.12;
export const POGO_BOUNCE_VEL = 12.8;

// Combat & Dodge feel
export const DODGE_SPEED = 17.5;
export const DODGE_DURATION = 0.22;
export const DODGE_COOLDOWN = 0.68;

export const ATTACK_DURATION = 0.20;
export const ATTACK_COOLDOWN = 0.24;
export const COMBO_WINDOW = 0.55;
export const BASE_DAMAGE = [22, 26, 40] as const;

export const PARRY_WINDOW = 0.24;
export const PARRY_COOLDOWN = 0.62;

export const BASE_MAX_HP = 6;
export const BASE_MAX_FLASKS = 3;

export const PARTICLE_POOL_SIZE = 140;
export const PROJECTILE_POOL_SIZE = 24;
export const SLASH_POOL_SIZE = 10;
export const POPUP_POOL_SIZE = 16;

export const RELICS: Record<RelicId, RelicDef> = {
  ember_edge: {
    id: 'ember_edge',
    name: 'Ember Edge',
    cost: 40,
    tagline: '+35% Blade Damage',
    description: 'Ignites your blade with solar embers, boosting all sword combos and pogo strikes by 35%.',
    accent: '#FF8C42',
  },
  phantom_cloak: {
    id: 'phantom_cloak',
    name: 'Phantom Cloak',
    cost: 45,
    tagline: 'Faster Dash + Shockwave',
    description: 'Cuts Shadow-Roll cooldown by 35% and unleashes a damaging light burst when dashing through foes.',
    accent: '#5CE6FF',
  },
  aegis_sigil: {
    id: 'aegis_sigil',
    name: 'Aegis Sigil',
    cost: 50,
    tagline: '+2 Max Vitality & Parry',
    description: 'Grants +2 Max HP (instantly healed) and widens your timed Parry window by 40%.',
    accent: '#FFE08A',
  },
  sundrinker_fang: {
    id: 'sundrinker_fang',
    name: 'Sun-Drinker Fang',
    cost: 55,
    tagline: 'Leech HP on Riposte / Finisher',
    description: 'Restores 1 Vitality whenever you land a Parry Riposte or slay an enemy with a 3rd-hit Finisher.',
    accent: '#FF4D6D',
  },
};

export const RELIC_ORDER: RelicId[] = [
  'ember_edge',
  'phantom_cloak',
  'aegis_sigil',
  'sundrinker_fang',
];
