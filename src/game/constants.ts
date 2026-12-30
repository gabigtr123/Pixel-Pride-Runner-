import type { BiomePalette } from './types';

// Native 16:9 retro pixel resolution (cleanly scales on 1440x900 and mobile)
export const VIRTUAL_WIDTH = 480;
export const VIRTUAL_HEIGHT = 270;

export const GROUND_Y = 224;
export const PLAYER_X = 76;

export const PLAYER_WIDTH = 16;
export const PLAYER_STAND_HEIGHT = 24;
export const PLAYER_DUCK_HEIGHT = 13;

// Platformer feel constants (pixels/sec & pixels/sec^2) — synced with Native Android
export const GRAVITY = 1180;
export const APEX_GRAVITY = 660;
export const FALL_GRAVITY = 1660;
export const FAST_FALL_GRAVITY = 2600;
export const APEX_VELOCITY_THRESHOLD = 56;
export const MAX_FALL_SPEED = 520;
export const MAX_FAST_FALL_SPEED = 680;
export const FAST_FALL_MIN_VY = 240;
export const JUMP_VELOCITY = -356;
export const DOUBLE_JUMP_VELOCITY = -324;
export const STOMP_BOUNCE_VELOCITY = -305;
export const STOMP_HIGH_BOUNCE_VELOCITY = -362;
export const SPRING_LAUNCH_VELOCITY = -455;
export const CRUMBLE_DELAY = 0.42;
export const CRUMBLE_FALL_GRAVITY = 900;
export const JUMP_CUT_MULTIPLIER = 0.5;
export const JUMP_CUT_MIN_VY = -90;
export const COYOTE_TIME = 0.11;
export const JUMP_BUFFER_TIME = 0.12;
export const PLAYER_CEILING_MARGIN = 10;

// Hero parity & v5.0 Movement Tech constants — synced 1:1 with Native Android
export const ASTRO_GLIDE_GRAVITY = 340;
export const ASTRO_GLIDE_MAX_FALL = 72;
export const NINJA_SMOKE_DASH_DURATION = 0.45;
export const AIR_DASH_DURATION = 0.16;
export const AIR_DASH_COOLDOWN = 2.8;
export const AIR_DASH_SPEED_BOOST = 220;
export const GROUND_SLAM_MIN_DROP_PX = 42;
export const GROUND_SLAM_RADIUS = 46;
export const GOLEM_GROUND_SLAM_RADIUS = 68;
export const BOSS_PROJ_COOLDOWN = 1.65;
export const BOSS_LOW_SHOT_OFFSET = 14;
export const BOSS_HIGH_SHOT_OFFSET = 21;

// v6.0 World Odyssey environmental, boss & ghost constants — synced 1:1 with Native Android
export const ZIP_RAIL_SPEED_MULT = 1.15;
export const ZIP_RAIL_JUMP_VELOCITY = -340;
export const GEYSER_LIFT_ACCEL = 1520;
export const GEYSER_MAX_UP_VY = -230;
export const WIND_TELEGRAPH_SECONDS = 1.1;
export const WIND_ACTIVE_SECONDS = 3.2;
export const WIND_TAILWIND_SPEED_MULT = 1.14;
export const WIND_HEADWIND_SPEED_MULT = 0.88;
export const CHRONO_BOOMERANG_RETURN_AGE = 0.65;
export const OMEGA_BOSS_HP = 8;
export const OMEGA_BOSS_BONUS_POINTS = 1500;
export const OMEGA_BOSS_BONUS_COINS = 50;
export const GHOST_SAMPLE_INTERVAL = 0.2; // 5Hz
export const GHOST_MAX_FRAMES = 600;

// v7.0 Horizons Overhaul: Fixed-timestep tactile physics, surface traction, cloth & interactive weather
export const RENDER_SCALE = 2; // High-DPI 960x540 logical rendering space (2x world coordinates)
export const FIXED_PHYSICS_DT = 1 / 120;
export const MAX_PHYSICS_SUBSTEPS = 4;

export const SPRING_STIFFNESS = 280;
export const SPRING_DAMPING = 18;
export const TILT_STIFFNESS = 140;
export const TILT_DAMPING = 14;

export const CLOTH_NODES = 5;
export const CLOTH_SEGMENT_LEN = 3.8;
export const MAX_DEBRIS = 48;

export const SURFACE_TRACTION = {
  normal: { accelRate: 12, slideSpeedMult: 1.0, jumpBoost: 1.0, landingCushion: 1.0 },
  wet: { accelRate: 8.5, slideSpeedMult: 1.14, jumpBoost: 1.0, landingCushion: 0.92 },
  ice: { accelRate: 3.8, slideSpeedMult: 1.24, jumpBoost: 1.03, landingCushion: 0.95 },
  snow: { accelRate: 9.5, slideSpeedMult: 0.96, jumpBoost: 0.98, landingCushion: 0.65 },
  rail: { accelRate: 16, slideSpeedMult: 1.15, jumpBoost: 1.0, landingCushion: 0.85 },
} as const;

export const WEATHER_TRANSITION_RATE = 0.32; // ~3.1s smooth fade 0 -> 1
export const WEATHER_LIGHTNING_TELEGRAPH = 1.15;
export const WEATHER_LIGHTNING_STRIKE_DURATION = 0.28;
export const WEATHER_LIGHTNING_RADIUS = 26;
export const WEATHER_HYDROPLANE_BOOST = 48;
export const WEATHER_THERMAL_LIFT = 1180;
export const WEATHER_THERMAL_MAX_UP_VY = -195;

// v8.0 Apex Overdrive: Dynamic Camera, Edge-Catch, Slide-Jump Vault, Drop-Through & Flow Overdrive
export const EDGE_CATCH_MARGIN_PX = 5;
export const VAULT_JUMP_IMPULSE = 54;
export const VAULT_BOOST_DURATION = 0.55;
export const DROP_THROUGH_DURATION = 0.22;
export const FLOW_MAX = 100;
export const FLOW_DECAY_PER_SEC = 5.5;
export const FLOW_OVERDRIVE_DURATION = 6.5;
export const FLOW_OVERDRIVE_SCORE_MULT = 1.5;
export const MAX_IMPACT_RINGS = 12;
export const CAMERA_MAX_LOOKAHEAD_X = 24;
export const CAMERA_ZOOM_STIFFNESS = 180;
export const CAMERA_ZOOM_DAMPING = 16;
export const BACKDROP_CROSSFADE_SECONDS = 3.2;

// v8.8 Kinetic Overdrive: Boost Rings, Style Trick Chains, Afterimages, Meteor Stomp & Dash Ledge-Pop
export const MAX_AFTERIMAGES = 8;
export const TRICK_CHAIN_DURATION = 3.8;
export const BOOST_RING_IMPULSE = 78;
export const BOOST_RING_DURATION = 0.65;
export const BOOST_RING_BONUS_POINTS = 150;
export const METEOR_STOMP_RADIUS = 52;
export const DASH_LEDGE_POP_PX = 9;
export const COIN_STREAK_DURATION = 1.45;

export const BASE_SPEED = 148;
export const MAX_SPEED = 295;
export const SAFE_OPENING_SECONDS = 2.6;
export const DISTANCE_PER_ZONE = 400;
export const DAY_NIGHT_CYCLE_SECONDS = 30; // 30s per full Day/Night cycle -> 90s per level (3 cycles)
export const CYCLES_PER_LEVEL = 3;
export const LEVEL_BONUS_POINTS = 250;
export const LEVEL_NAMES = [
  'HIGHLAND MEADOWS',
  'PYRAMID CANYON',
  'STARLIGHT CITY',
  'CRYSTAL PEAKS',
  'CYBER SKYWAY',
  'SUNKEN ATLANTIS',
  'CLOCKWORK SKYSHIP',
  'ASTRAL CITADEL',
] as const;

export const MAX_PARTICLES = 96;
export const MAX_FLOATING_TEXTS = 16;
export const COMBO_DURATION = 3.2;
export const CLOSE_CALL_JUMP_MARGIN = 16;
export const CLOSE_CALL_DUCK_MARGIN = 14;
export const CLOSE_CALL_BONUS_POINTS = 50;
export const BEST_FLAG_MIN_DISTANCE = 25;

export const BEST_SCORE_STORAGE_KEY = 'pixel_stride_best_score_v1';
export const MODE_BEST_SCORES_STORAGE_KEY = 'pixel_stride_mode_best_scores_v1';
export const BEST_DISTANCE_STORAGE_KEY = 'pixel_stride_best_distance_v1';
export const MUTED_STORAGE_KEY = 'pixel_stride_muted_v1';
export const CHARACTER_STORAGE_KEY = 'pixel_stride_character_v1';
export const ODYSSEY_STORAGE_KEY = 'pixel_stride_odyssey_v6';
export const GHOST_STORAGE_KEY = 'pixel_stride_ghosts_v6';
export const JUKEBOX_STORAGE_KEY = 'pixel_stride_jukebox_v6';

export const BIOMES: BiomePalette[] = [
  {
    name: 'SUNLIT HIGHLANDS',
    skyTop: '#3C74E6',
    skyMid: '#68A4FC',
    skyHorizon: '#A8D8FF',
    celestialType: 'sun',
    celestialColor: '#FFF4A8',
    starAlpha: 0,
    cloudMain: '#FFFFFF',
    cloudShadow: '#C8E0F8',
    farMountain: '#4468B0',
    nearHill: '#2C8854',
    ruinColor: '#566480',
    ruinHighlight: '#8898B8',
    grassTop: '#48C848',
    grassTrim: '#208834',
    dirtMain: '#A85C30',
    dirtDark: '#6C3618',
    dirtAccent: '#D08048',
  },
  {
    name: 'AMBER CANYON',
    skyTop: '#6C2848',
    skyMid: '#C85434',
    skyHorizon: '#F8B050',
    celestialType: 'sunset',
    celestialColor: '#FFE084',
    starAlpha: 0.18,
    cloudMain: '#FFD49C',
    cloudShadow: '#D07450',
    farMountain: '#7C3448',
    nearHill: '#9C422C',
    ruinColor: '#5E282C',
    ruinHighlight: '#B0583C',
    grassTop: '#E49838',
    grassTrim: '#A8581E',
    dirtMain: '#843824',
    dirtDark: '#521E18',
    dirtAccent: '#B85C34',
  },
  {
    name: 'STARLIGHT CITADEL',
    skyTop: '#0E1230',
    skyMid: '#1C2454',
    skyHorizon: '#34407A',
    celestialType: 'moon',
    celestialColor: '#F4F6D8',
    starAlpha: 1,
    cloudMain: '#404E88',
    cloudShadow: '#262F5C',
    farMountain: '#1B2248',
    nearHill: '#263458',
    ruinColor: '#36446C',
    ruinHighlight: '#6074A8',
    grassTop: '#38A88C',
    grassTrim: '#1E6860',
    dirtMain: '#383E5C',
    dirtDark: '#20243C',
    dirtAccent: '#58628A',
  },
  {
    name: 'DAWN PEAKS',
    skyTop: '#38306C',
    skyMid: '#8C4E78',
    skyHorizon: '#F4A488',
    celestialType: 'dawn',
    celestialColor: '#FFF0C4',
    starAlpha: 0.35,
    cloudMain: '#FFE6DC',
    cloudShadow: '#C48494',
    farMountain: '#54447C',
    nearHill: '#385C78',
    ruinColor: '#485070',
    ruinHighlight: '#90A0C4',
    grassTop: '#78D0B8',
    grassTrim: '#3C8888',
    dirtMain: '#545E78',
    dirtDark: '#30384E',
    dirtAccent: '#8290B0',
  },
  {
    name: 'FROST TUNDRA',
    skyTop: '#1A3468',
    skyMid: '#3C6EA8',
    skyHorizon: '#A8DCFF',
    celestialType: 'moon',
    celestialColor: '#ECFAFF',
    starAlpha: 0.55,
    cloudMain: '#F2FAFF',
    cloudShadow: '#A2CBE8',
    farMountain: '#36588A',
    nearHill: '#5A84B4',
    ruinColor: '#4A6894',
    ruinHighlight: '#B4D8F8',
    grassTop: '#E8F8FF',
    grassTrim: '#9AD0F0',
    dirtMain: '#4A6484',
    dirtDark: '#2A3E58',
    dirtAccent: '#86B0D8',
    weather: 'snow',
  },
  {
    name: 'VOLCANIC FORGE',
    skyTop: '#240C18',
    skyMid: '#681820',
    skyHorizon: '#D84C24',
    celestialType: 'sunset',
    celestialColor: '#FF8438',
    starAlpha: 0.25,
    cloudMain: '#8A3028',
    cloudShadow: '#4C181C',
    farMountain: '#3C141E',
    nearHill: '#541E22',
    ruinColor: '#301C28',
    ruinHighlight: '#A83828',
    grassTop: '#FF7028',
    grassTrim: '#B82818',
    dirtMain: '#38222C',
    dirtDark: '#1E1018',
    dirtAccent: '#783430',
    weather: 'embers',
  },
  {
    name: 'CYBER NEON SKYWAY',
    skyTop: '#0A0820',
    skyMid: '#221048',
    skyHorizon: '#681E78',
    celestialType: 'moon',
    celestialColor: '#FF68D8',
    starAlpha: 0.85,
    cloudMain: '#543088',
    cloudShadow: '#281448',
    farMountain: '#1A103C',
    nearHill: '#281854',
    ruinColor: '#342068',
    ruinHighlight: '#58F0FF',
    grassTop: '#48F0FF',
    grassTrim: '#1E88B8',
    dirtMain: '#1C1634',
    dirtDark: '#100C22',
    dirtAccent: '#B848E8',
  },
  {
    name: 'SUNKEN ATLANTIS',
    skyTop: '#062038',
    skyMid: '#0E4868',
    skyHorizon: '#208898',
    celestialType: 'moon',
    celestialColor: '#98FFF4',
    starAlpha: 0.45,
    cloudMain: '#48C8D8',
    cloudShadow: '#1A6880',
    farMountain: '#0A3854',
    nearHill: '#12586C',
    ruinColor: '#1E6478',
    ruinHighlight: '#58F8E8',
    grassTop: '#38E8C8',
    grassTrim: '#149888',
    dirtMain: '#183C54',
    dirtDark: '#0C2234',
    dirtAccent: '#48A8B8',
    weather: 'bubbles',
  },
  {
    name: 'CLOCKWORK SKYSHIP',
    skyTop: '#382218',
    skyMid: '#8C4E28',
    skyHorizon: '#E8A854',
    celestialType: 'sunset',
    celestialColor: '#FFF0A0',
    starAlpha: 0.15,
    cloudMain: '#FFE0B0',
    cloudShadow: '#C48448',
    farMountain: '#543424',
    nearHill: '#784828',
    ruinColor: '#6C4828',
    ruinHighlight: '#F4C860',
    grassTop: '#E4B444',
    grassTrim: '#A46C20',
    dirtMain: '#5C3A24',
    dirtDark: '#361E14',
    dirtAccent: '#C88844',
  },
  {
    name: 'ASTRAL CITADEL',
    skyTop: '#08041C',
    skyMid: '#240E4C',
    skyHorizon: '#682488',
    celestialType: 'moon',
    celestialColor: '#FF88F4',
    starAlpha: 1,
    cloudMain: '#8848C8',
    cloudShadow: '#3C1A68',
    farMountain: '#1C0E3C',
    nearHill: '#30165C',
    ruinColor: '#442078',
    ruinHighlight: '#FF78E8',
    grassTop: '#B878FF',
    grassTrim: '#6834B8',
    dirtMain: '#241444',
    dirtDark: '#120826',
    dirtAccent: '#D868F0',
  },
];
