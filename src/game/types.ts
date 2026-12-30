import type { ChallengeSpec } from './challenge';
import type { GhostData, GhostKeyframe, GhostSample } from './ghost';
import type { RelicId } from './relics';

export type { ChallengeSpec } from './challenge';
export type { GhostData, GhostKeyframe, GhostSample } from './ghost';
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

export type GameMode = 'endless' | 'daily' | 'hardcore' | 'bossRush' | 'odyssey';

export type BossKind =
  | 'beetle'
  | 'golem'
  | 'drone'
  | 'wyrm'
  | 'krampus'
  | 'kraken'
  | 'automaton'
  | 'omega';

export interface BossProjectile {
  id: number;
  x: number;
  y: number;
  vx: number;
  size: number;
  returning?: boolean;
  age?: number;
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
  | 'starCoin'
  | 'boostRing'
  | 'shield'
  | 'heart'
  | 'magnet'
  | 'doubleScore'
  | 'slowMo'
  | 'turboDash';

export type MusicTrackId =
  | 'auto'
  | 'highlands'
  | 'canyon'
  | 'starlight'
  | 'peaks'
  | 'cyber'
  | 'atlantis'
  | 'clockwork'
  | 'astral'
  | 'xmas'
  | 'boss'
  | 'omegaBoss';

export type AudioEvent =
  | { type: 'jump'; pitchScale: number }
  | { type: 'doubleJump'; pitchScale: number }
  | { type: 'land' }
  | { type: 'slide' }
  | { type: 'dash' }
  | { type: 'slam' }
  | { type: 'relic' }
  | { type: 'coin'; combo: number }
  | { type: 'starCoin'; count: number }
  | { type: 'boostRing' }
  | { type: 'graze'; chain: number }
  | { type: 'grind' }
  | { type: 'wind'; direction: -1 | 1 }
  | { type: 'thunder' }
  | { type: 'splash' }
  | { type: 'vault' }
  | { type: 'flowStart' }
  | { type: 'victory' }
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

export type SurfaceType = 'normal' | 'wet' | 'ice' | 'snow' | 'rail';

export type WeatherRegime = 'clear' | 'rain' | 'storm' | 'snow' | 'fog' | 'heat';

export interface ClothNode {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
}

export interface DebrisParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  vRot: number;
  restitution: number;
  color: string;
  accentColor: string;
  life: number;
  maxLife: number;
  shape: 'shard' | 'droplet' | 'spark' | 'leaf';
}

export interface SurfacePatch {
  id: number;
  kind: 'puddle' | 'ice' | 'snowdrift';
  x: number;
  width: number;
  splashTimer: number;
}

export interface LightningStrike {
  id: number;
  x: number;
  telegraphTimer: number;
  strikeTimer: number;
  active: boolean;
  resolved: boolean;
  seed: number;
}

export interface ThermalUpdraft {
  id: number;
  x: number;
  width: number;
  height: number;
  phase: number;
}

export interface WeatherRuntimeState {
  current: WeatherRegime;
  target: WeatherRegime;
  intensity: number; // 0..1 smooth atmospheric intensity
  physicsEnabled: boolean;
  windVx: number; // pixels/sec horizontal wind vector (negative = headwind, positive = tailwind)
  targetWindVx: number;
  gustTimer: number;
  wetness: number; // 0..1 ground wetness & reflection intensity
  snowAccumulation: number; // 0..1 snow cover on ground/platforms
  fogDensity: number; // 0..1 volumetric fog density
  heatShimmer: number; // 0..1 heat haze & ember intensity
  lightningFlash: number; // 0..1 screen-wide lightning illumination flash
  lightningCooldown: number;
  patchCooldown: number;
  thermalCooldown: number;
  hydroplaneTimer: number;
  liveWindKmh: number | null;
  livePrecipMm: number | null;
  puddlesAndPatches: SurfacePatch[];
  lightningStrikes: LightningStrike[];
  thermals: ThermalUpdraft[];
}

export interface ImpactRing {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  lineWidth: number;
  life: number;
  maxLife: number;
}

export interface CameraState {
  lookAheadX: number;
  offsetY: number;
  zoom: number;
  zoomVelocity: number;
  launchProgress: number; // 0 (title vista) -> 1 (action framing)
  chromaticFlash: number; // 0..1 brief micro-pulse on heavy impact
  impactRings: ImpactRing[];
  ringCursor: number;
}

export interface PlayerState {
  x: number;
  y: number; // bottom Y coordinate (feet)
  vy: number;
  vxImpulse: number; // transient horizontal momentum impulse (hydroplane, vault, knockback, wind burst)
  width: number;
  height: number;
  standHeight: number;
  duckHeight: number;
  onGround: boolean;
  onPlatform: boolean;
  surface: SurfaceType;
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
  scaleVx: number;
  scaleVy: number;
  tiltAngle: number;
  tiltVelocity: number;
  cloth: ClothNode[];
  runCycleDist: number;
  slideDustTimer: number;
  footstepDustTimer: number;
  dropThroughTimer: number;
  vaultBoostTimer: number;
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
  grinding: boolean;
  boostRingTimer: number;
  afterimageTimer: number;
}

export interface AfterimageGhost {
  active: boolean;
  x: number;
  y: number;
  ducking: boolean;
  scaleX: number;
  scaleY: number;
  color: string;
  life: number;
  maxLife: number;
}

export type PlatformKind = 'solid' | 'spring' | 'crumbling' | 'moving' | 'zipRail';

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
  originX?: number;
  originY?: number;
  patrolAxis?: 'x' | 'y';
  patrolAmp?: number;
  patrolSpeed?: number;
  patrolPhase?: number;
}

export interface GeyserEntity {
  id: number;
  x: number;
  width: number;
  height: number;
  phaseTimer: number;
  active: boolean;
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
  weather?: 'snow' | 'embers' | 'bubbles';
}

export type VisualTheme = 'classic' | 'winter' | 'christmas' | 'neon' | 'plastic';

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
  krakenDefeated?: boolean;
  automatonDefeated?: boolean;
  omegaDefeated?: boolean;
  christmasTheme?: boolean;
  visualTheme?: VisualTheme;
  gameMode: GameMode;
  isNewBest: boolean;
  activeRelics?: RelicId[];
  dashes?: number;
  slamKos?: number;
  challengeCode?: string;
  challengeBeaten?: boolean;
  odysseyStage?: number;
  odysseyRemix?: boolean;
  odysseyCleared?: boolean;
  odysseyStarsEarned?: number;
  runStarCoins?: number;
  runGrindMeters?: number;
  runWindGustsSurvived?: number;
  ghostCode?: string;
  ghostBeaten?: boolean;
  ghostSplitMeters?: number | null;
}

export interface HudPhysicsSnapshot {
  speedMs: number;
  vxMs: number;
  vyMs: number;
  altitudeM: number;
  kineticEnergyJ: number;
  potentialEnergyJ: number;
  mechanicalEnergyJ: number;
  dragForceN: number;
  frictionCoeff: number;
  airDensityKgM3: number;
  reynoldsNumber: number;
  gForce: number;
  atmosphereLabel: string;
}

export interface HudSnapshot {
  phase: GamePhase;
  characterId: CharacterId;
  gameMode: GameMode;
  visualTheme: VisualTheme;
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
  grinding: boolean;
  windDirection: -1 | 0 | 1;
  windTelegraphTimer: number;
  windActiveTimer: number;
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
  omegaDefeated: boolean;
  omegaPhase: 0 | 1 | 2 | 3;
  odysseyLoop: number;
  odysseyStage: number | null;
  odysseyRemix: boolean;
  odysseyCleared: boolean;
  odysseyStarsEarned: number;
  runStarCoins: number;
  runGrindMeters: number;
  runWindGustsSurvived: number;
  activeGhost: GhostData | null;
  ghostState: GhostSample | null;
  ghostSplitMeters: number | null;
  ghostBeaten: boolean;
  weatherRegime: WeatherRegime;
  weatherIntensity: number;
  playerSurface: SurfaceType;
  hydroplaneActive: boolean;
  flowMeter: number; // 0..100
  flowOverdriveActive: boolean;
  flowOverdriveSeconds: number;
  vaultActive: boolean;
  trickChain: number;
  trickTimer: number;
  lastTrickLabel: string;
  boostRingActive: boolean;
  physics: HudPhysicsSnapshot;
  finalRun: RunSnapshot | null;
}

export interface GameState {
  phase: GamePhase;
  characterId: CharacterId;
  gameMode: GameMode;
  christmasTheme: boolean;
  visualTheme?: VisualTheme;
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
  krakenDefeated: boolean;
  automatonDefeated: boolean;
  omegaDefeated: boolean;
  omegaPhase: 0 | 1 | 2 | 3;
  odysseyLoop: number;
  bossRushCooldown: number;
  activeRelics: RelicId[];
  pendingRelicChoices: RelicId[];
  pendingRelicDraftTimer: number;
  vampiricStompCounter: number;
  runDashes: number;
  runSlamKos: number;
  runStarCoins: number;
  runGrindMeters: number;
  runWindGustsSurvived: number;
  voltArcTimer: number;
  voltArcTargetX: number;
  voltArcTargetY: number;
  activeChallenge?: ChallengeSpec | null;
  challengeBeaten: boolean;
  challengeSeed: number | null;
  windDirection: -1 | 0 | 1;
  windTelegraphTimer: number;
  windActiveTimer: number;
  windCooldown: number;
  geysers: GeyserEntity[];
  geyserCooldown: number;
  odysseyStage: number | null;
  odysseyRemix: boolean;
  odysseyCleared: boolean;
  odysseyStarsEarned: number;
  odysseyHitsTaken: number;
  odysseyStarCoinSpawnsDone: number;
  odysseyBossSpawned: boolean;
  activeGhost: GhostData | null;
  ghostState: GhostSample | null;
  ghostSplitMeters: number | null;
  ghostBeaten: boolean;
  ghostSampleTimer: number;
  ghostLastRecordedDist: number;
  ghostRecordedFrames: GhostKeyframe[];
  ghostSeed: number;
  magnetDurationBonus: number;
  coinBonusPoints: number;
  powerupCooldownReduction: number;
  elapsed: number;
  runTime: number;
  physicsAccumulator: number;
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
  coinStreak: number;
  coinStreakTimer: number;
  trickChain: number;
  trickTimer: number;
  lastTrickLabel: string;
  boostRingsPassed: number;
  flowMeter: number; // 0..100
  flowOverdriveTimer: number;
  zoneIndex: number;
  startZoneIndex: number;
  zoneBannerTimer: number;
  level: number;
  startLevel: number;
  dayCycleCount: number;
  levelBannerTimer: number;
  hitstopTimer: number;
  hitstopDashQueued: boolean;
  hitstopDuckQueued: boolean;
  hitstopJumpReleaseQueued: boolean;
  shakeTrauma: number;
  gameOverDelayTimer: number;
  nextEntityId: number;
  hazardCooldown: number;
  platformCooldown: number;
  coinArcCooldown: number;
  powerupCooldown: number;
  camera: CameraState;
  player: PlayerState;
  weather: WeatherRuntimeState;
  physicsTelemetry: import('./scientificPhysics').PhysicsTelemetry;
  platforms: PlatformEntity[];
  hazards: HazardEntity[];
  pickups: PickupEntity[];
  particles: Particle[];
  particleCursor: number;
  debris: DebrisParticle[];
  debrisCursor: number;
  afterimages: AfterimageGhost[];
  afterimageCursor: number;
  floatingTexts: FloatingText[];
  textCursor: number;
  audioQueue: AudioEvent[];
  finalRun: RunSnapshot | null;
}
