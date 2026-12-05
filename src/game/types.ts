import type { ChallengeSpec } from './challenge';
import type { RelicId } from './relics';

export type { ChallengeSpec } from './challenge';
export type { RelicId } from './relics';

export type GamePhase = 'title' | 'playing' | 'paused' | 'perkDraft' | 'gameover';

export type CharacterId =
  | 'stride'
  | 'lily'
  | 'knight'
  | 'ninja'
  | 'astro'
  | 'volt'
  | 'golem'
  | 'custom';

export type PlayableHeroId = Exclude<CharacterId, 'custom'>;

export type EmoteId = 'salute' | 'backflip' | 'sparkle' | 'crownFlash';

export type CharacterGender = 'male' | 'female';

export interface CustomCharacterConfig {
  name: string;
  gender: CharacterGender;
  skinId: string;
  hairId: string;
  scarfId: string;
  outfitId: string;
  perkHeroId?: Exclude<CharacterId, 'custom'>;
  emote?: EmoteId;
}

export type TrailId = 'classic' | 'rainbow' | 'blossom' | 'ember' | 'holiday';

export type HatId = 'none' | 'crown' | 'wizard' | 'santa' | 'visor' | 'halo';

export type CapeId = 'none' | 'hero' | 'jetpack' | 'wings';

export type GadgetId = 'springBoots' | 'megaMagnet' | 'autoShield' | 'secondWind' | 'goldenTouch';

export type BoosterId = 'headStart' | 'shieldPack' | 'doublePotion';

export type PetId = 'none' | 'fox' | 'owl' | 'dragon' | 'reindeer' | 'cyberCat' | 'phoenix';

export type GameMode = 'endless' | 'daily' | 'hardcore' | 'bossRush';

export type BossKind = 'beetle' | 'golem' | 'drone' | 'wyrm' | 'krampus';

export interface BossProjectile {
  id: number;
  x: number;
  y: number;
  vx: number;
  size: number;
}

export interface BossEntity {
  id: number;
  kind: BossKind;
  name: string;
  x: number;
  y: number;
  targetX: number;
  baseY: number;
  width: number;
  height: number;
  hp: number;
  maxHp: number;
  attackTimer: number;
  phaseTimer: number;
  hitFlash: number;
  stompCooldown: number;
  pendingLevel: number;
  enraged?: boolean;
  projTimer?: number;
}

export type OrientationMode = 'portrait' | 'landscape';

export interface RenderViewport {
  mode: OrientationMode;
  width: number;
  height: number;
  cameraX: number;
  worldOffsetY: number;
}

export type HazardKind = 'spike' | 'hopper' | 'swooper' | 'flame';

export type PickupKind =
  | 'coin'
  | 'gift'
  | 'shield'
  | 'heart'
  | 'magnet'
  | 'doubleScore'
  | 'slowMo'
  | 'turboDash';

export type AudioEvent =
  | { type: 'jump'; pitchScale: number }
  | { type: 'doubleJump'; pitchScale: number }
  | { type: 'land' }
  | { type: 'slide' }
  | { type: 'dash' }
  | { type: 'slam' }
  | { type: 'relic' }
  | { type: 'coin'; combo: number }
  | { type: 'powerup'; kind: 'shield' | 'heart' | 'magnet' | 'doubleScore' | 'slowMo' | 'turboDash' }
  | { type: 'stomp' }
  | { type: 'telegraph' }
  | { type: 'shieldBreak' }
  | { type: 'hurt' }
  | { type: 'gameOver' }
  | { type: 'start' }
  | { type: 'zoneUp' };

export interface InputFrame {
  jumpHeld: boolean;
  jumpJustPressed: boolean;
  jumpJustReleased: boolean;
  duckHeld: boolean;
  duckJustPressed: boolean;
  dashJustPressed?: boolean;
}

export interface PlayerState {
  x: number;
  y: number; // bottom Y coordinate (feet)
  vy: number;
  width: number;
  height: number;
  standHeight: number;
  duckHeight: number;
  onGround: boolean;
  onPlatform: boolean;
  isDucking: boolean;
  jumpsRemaining: number;
  maxJumps: number;
  coyoteTimer: number;
  jumpBufferTimer: number;
  jumpCutActive: boolean;
  airStompChain: number;
  hp: number;
  maxHp: number;
  invulnTimer: number;
  hitFlashTimer: number;
  hurtAnimationTimer: number;
  shieldActive: boolean;
  magnetTimer: number;
  doubleScoreTimer: number;
  slowMoTimer: number;
  turboDashTimer: number;
  autoShieldTimer: number;
  secondWindUsed: boolean;
  trailTimer: number;
  scaleX: number;
  scaleY: number;
  runCycleDist: number;
  slideDustTimer: number;
  koActive: boolean;
  koVy: number;
  koRot: number;
  dashTimer: number;
  dashCooldown: number;
  dashMaxCooldown: number;
  slamArmed: boolean;
  slamFallStartY: number;
  slamShockwaveTimer: number;
  slamShockwaveRadius: number;
  smokeDashTimer: number;
  emoteTimer: number;
  activeEmote: EmoteId | null;
}

export type PlatformKind = 'solid' | 'spring' | 'crumbling';

export interface PlatformEntity {
  id: number;
  x: number;
  y: number; // top surface Y
  width: number;
  height: number;
  kind?: PlatformKind;
  crumbling?: boolean;
  crumbleTimer?: number;
  collapsed?: boolean;
  fallVy?: number;
  springAnimTimer?: number;
}

export interface HazardEntity {
  id: number;
  kind: HazardKind;
  x: number;
  y: number; // top-left Y
  width: number;
  height: number;
  baseY: number;
  vx: number;
  vy: number;
  phaseTimer: number;
  telegraphTimer: number;
  telegraphSounded: boolean;
  isActive: boolean; // used by flame flare & hopper hop
  stomped: boolean;
  koTimer: number;
  koVx: number;
  koVy: number;
  hitFlash: number;
  nearMissAwarded?: boolean;
}

export interface PickupEntity {
  id: number;
  kind: PickupKind;
  x: number;
  y: number;
  width: number;
  height: number;
  bobOffset: number;
  collected: boolean;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
}

export interface FloatingText {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface BiomePalette {
  name: string;
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  celestialType: 'sun' | 'sunset' | 'moon' | 'dawn';
  celestialColor: string;
  starAlpha: number;
  cloudMain: string;
  cloudShadow: string;
  farMountain: string;
  nearHill: string;
  ruinColor: string;
  ruinHighlight: string;
  grassTop: string;
  grassTrim: string;
  dirtMain: string;
  dirtDark: string;
  dirtAccent: string;
  weather?: 'snow' | 'embers';
}

export interface RunSnapshot {
  score: number;
  bestScore: number;
  distance: number;
  coins: number;
  stomps: number;
  zoneName: string;
  zoneIndex: number;
  level: number;
  bossesDefeated: number;
  krampusDefeated?: boolean;
  christmasTheme?: boolean;
  gameMode: GameMode;
  isNewBest: boolean;
  activeRelics?: RelicId[];
  dashes?: number;
  slamKos?: number;
  challengeCode?: string;
  challengeBeaten?: boolean;
}

export type FinalRunSummary = RunSnapshot;

export interface HudSnapshot {
  phase: GamePhase;
  characterId: CharacterId;
  gameMode: GameMode;
  score: number;
  bestScore: number;
  distance: number;
  coins: number;
  combo: number;
  hp: number;
  maxHp: number;
  damageFlash: boolean;
  shieldActive: boolean;
  magnetSeconds: number;
  doubleScoreSeconds: number;
  slowMoSeconds: number;
  turboDashSeconds: number;
  dashCooldown: number;
  dashMaxCooldown: number;
  dashReady: boolean;
  activeRelics: RelicId[];
  pendingRelicChoices: RelicId[];
  activeChallenge: ChallengeSpec | null;
  challengeBeaten: boolean;
  zoneName: string;
  zoneIndex: number;
  zoneBannerTimer: number;
  level: number;
  dayCycleCount: number;
  levelBannerTimer: number;
  bossName: string | null;
  bossHp: number;
  bossMaxHp: number;
  finalRun: RunSnapshot | null;
}

export interface GameState {
  phase: GamePhase;
  characterId: CharacterId;
  gameMode: GameMode;
  christmasTheme: boolean;
  customCharacter?: CustomCharacterConfig;
  trailId: TrailId;
  hatId: HatId;
  capeId: CapeId;
  petId: PetId;
  gadgets: GadgetId[];
  petActionTimer: number;
  boss: BossEntity | null;
  bossProjectiles: BossProjectile[];
  bossesDefeated: number;
  krampusDefeated: boolean;
  bossRushCooldown: number;
  activeRelics: RelicId[];
  pendingRelicChoices: RelicId[];
  pendingRelicDraftTimer: number;
  vampiricStompCounter: number;
  runDashes: number;
  runSlamKos: number;
  voltArcTimer: number;
  voltArcTargetX: number;
  voltArcTargetY: number;
  activeChallenge?: ChallengeSpec | null;
  challengeBeaten: boolean;
  challengeSeed: number | null;
  magnetDurationBonus: number;
  coinBonusPoints: number;
  powerupCooldownReduction: number;
  elapsed: number;
  runTime: number;
  distance: number; // meters-like unit
  bestDistance: number;
  runStartBestDistance: number;
  bestDistanceFlagPassed: boolean;
  worldScroll: number; // pixels traveled
  speed: number; // pixels/sec
  score: number;
  bonusScore: number;
  bestScore: number;
  modeBestScores: Record<GameMode, number>;
  runStartBestScore: number;
  coins: number;
  stomps: number;
  closeCalls: number;
  combo: number;
  comboTimer: number;
  zoneIndex: number;
  zoneBannerTimer: number;
  level: number;
  dayCycleCount: number;
  levelBannerTimer: number;
  hitstopTimer: number;
  shakeTrauma: number;
  gameOverDelayTimer: number;
  nextEntityId: number;
  hazardCooldown: number;
  platformCooldown: number;
  coinArcCooldown: number;
  powerupCooldown: number;
  player: PlayerState;
  platforms: PlatformEntity[];
  hazards: HazardEntity[];
  pickups: PickupEntity[];
  particles: Particle[];
  particleCursor: number;
  floatingTexts: FloatingText[];
  textCursor: number;
  audioQueue: AudioEvent[];
  finalRun: RunSnapshot | null;
}
