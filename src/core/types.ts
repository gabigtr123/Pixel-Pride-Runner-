export type WorldId = 'dunes' | 'sanctum' | 'observatory';

export type GameMode = 'stage' | 'endless';

export type RunPhase = 'title' | 'playing' | 'paused' | 'complete' | 'fallen';

export interface TerrainKnot {
  x: number;
  y: number;
}

export interface TerrainSpan {
  id: number;
  knots: TerrainKnot[];
  startX: number;
  endX: number;
}

export type StructureKind =
  | 'arch'      // Architectural archway: slide under OR land & run on top terrace
  | 'platform'  // Elevated Monument Valley arched stone viaduct with colonnade
  | 'gate'      // Luminous Light Gate: resets air-dash, boosts speed & flow
  | 'ribbon'    // Flowing luminous aerial ribbon rail (World 2 signature)
  | 'monolith'  // Etched stone wall-kick obelisk (World 3 signature)
  | 'barrier'   // Translucent crystal temple gate: jump over OR smash with Dash/Overdrive!
  | 'hazard'    // Dark geometric obsidian thorns (near-miss grazeable!)
  | 'updraft'   // Shimmering vertical wind column that lifts gliding travelers high
  | 'bridge'    // Ancient sandstone slab that gracefully crumbles after passage
  | 'bounce'    // Luminous architectural lotus resonance pad: launches sky-high for flips!
  | 'ring'      // Floating golden harmonic speed ring: chainable aerial trajectory boost!
  | 'banner'    // Interactive silk prayer banner / temple lantern awakened as you glide past!
  | 'boulder';  // Dynamic rolling ancient stone sphere tumbling down slopes (vault or smash!)

export interface WorldStructure {
  id: number;
  kind: StructureKind;
  x: number;
  /** Bottom / anchor elevation in meters (world Y). */
  y: number;
  width: number;
  height: number;
  endY?: number;
  clearance?: number;
  triggered?: boolean;
  shattered?: boolean;
  shatterTime?: number;
  grazed?: boolean;
  collapseTimer?: number;
  collapsed?: boolean;
  fallOffset?: number;
  ripple?: number;
  /** Dynamic rolling boulder kinematics */
  vx?: number;
  rot?: number;
}

export interface LightShard {
  id: number;
  x: number;
  y: number;
  collected: boolean;
  collectAnim: number;
  phase: number;
}

export interface AmbientParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  kind: 'dust' | 'spark' | 'shard' | 'ring' | 'wind' | 'petal' | 'ember';
}

export interface HeroAfterimage {
  active: boolean;
  x: number;
  y: number;
  facing?: 1 | -1;
  leanAngle: number;
  spinAngle: number;
  sliding: boolean;
  gliding: boolean;
  life: number;
  maxLife: number;
}

export interface DamageNumber {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  value: string;
  crit: boolean;
  life: number;
  maxLife: number;
}

export interface AmbientBird {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  wingPhase: number;
  scale: number;
}

export interface ShootingStar {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

export interface CalligraphicWhisper {
  active: boolean;
  text: string;
  x: number;
  y: number;
  life: number;
  maxLife: number;
}

export interface GhostSample {
  t: number;
  x: number;
  y: number;
  sliding: number;
  gliding: number;
}

export interface InputState {
  /** Direct horizontal movement input: -1 Left, 0 Stop/Idle, +1 Right */
  moveX?: number;
  jumpHeld: boolean;
  jumpPressed: boolean;
  diveHeld: boolean;
  dashPressed: boolean;
  /** Standalone snappy Sunblade Slash & Parry (J / Z / F / Left-Click) independent of Dash cooldown */
  slashPressed?: boolean;
}

export type EnemyKind = 'drone' | 'scarab' | 'golem';

export interface WorldEnemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  baseX: number;
  baseY: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  alive: boolean;
  hitAnim: number;
  patrolRange: number;
  fireCooldown: number;
  telegraphTimer: number;
  phase: number;
  hp?: number;
  maxHp?: number;
  hitFlashTimer?: number;
  staggerTimer?: number;
  knockbackVx?: number;
  deathTimer?: number;
  facing?: 1 | -1;
  lungeTimer?: number;
  lastHitSwingId?: number;
  isBoss?: boolean;
  bossName?: string;
}

export interface EnergyOrb {
  active: boolean;
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  parried: boolean;
  ownerEnemyId: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface SlashArc {
  active: boolean;
  x: number;
  y: number;
  angle: number;
  radius: number;
  life: number;
  maxLife: number;
  kind: 'slash' | 'parry' | 'slam';
  color: string;
}

export interface RunnerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Horizontal facing direction: +1 Right, -1 Left */
  facing: 1 | -1;
  /** Last safe solid ledge position for forgiving chasm rescue */
  safeX: number;
  safeY: number;
  grounded: boolean;
  groundSlope: number;
  sliding: boolean;
  diving: boolean;
  gliding: boolean;
  inUpdraft: boolean;
  dashing: boolean;
  dashTimer: number;
  dashCooldown: number;
  slashTimer: number;
  slashCooldown: number;
  slashBufferTimer: number;
  slashCombo: number;
  swingId?: number;
  attackKind: 'none' | 'slash' | 'slam' | 'parry';
  grinding: boolean;
  grindStructureId: number | null;
  jumpsUsed: number;
  coyoteTimer: number;
  jumpBufferTimer: number;
  dashBufferTimer: number;
  runPhase: number;
  leanAngle: number;
  spinAngle: number;
  spinCount: number;
  spinArmed: boolean;
  spinCompleted: boolean;
  squashX: number;
  squashY: number;
  invulnTimer: number;
  wallKickTimer: number;
  zenRescueTimer: number;
  /** 3-pip armor shield (synced with hasShield = shieldPips > 0) */
  shieldPips: number;
  hasShield: boolean;
  afterimageTimer: number;
}

export interface ScarfNode {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
}

export interface CameraState {
  x: number;
  y: number;
  viewHeight: number;
  shake: number;
  warp: number;
  /** Subtle dynamic Dutch-tilt banking (radians) on steep dives, grinds & rings! */
  roll: number;
}

export interface StageDefinition {
  id: string;
  worldId: WorldId;
  stageNumber: 1 | 2 | 3;
  name: string;
  subtitle: string;
  length: number;
  baseSpeed: number;
  shardGoal: number;
  spans: TerrainSpan[];
  structures: WorldStructure[];
  enemies: WorldEnemy[];
  shards: LightShard[];
  landmarks: ScenicLandmark[];
}

export interface ScenicLandmark {
  x: number;
  y: number;
  kind:
    | 'spire'
    | 'ruinArch'
    | 'obelisk'
    | 'aqueduct'
    | 'ring'
    | 'monolithPair'
    | 'astrolabe'
    | 'templeDome'
    | 'waterfall'
    | 'cypress';
  scale: number;
  layer: 'far' | 'mid' | 'fore';
}

export type AudioEvent =
  | { type: 'jump'; second: boolean }
  | { type: 'land'; impact: number }
  | { type: 'dash' }
  | { type: 'slash' }
  | { type: 'parry' }
  | { type: 'enemyKill' }
  | { type: 'orbFire' }
  | { type: 'slam' }
  | { type: 'gate'; flow: number }
  | { type: 'shard'; streak: number }
  | { type: 'shatter' }
  | { type: 'wallKick' }
  | { type: 'grindStart' }
  | { type: 'somersault'; flips: number }
  | { type: 'updraft' }
  | { type: 'bridgeCrumble' }
  | { type: 'bounce' }
  | { type: 'ring'; chain: number }
  | { type: 'graze' }
  | { type: 'banner' }
  | { type: 'overdrive' }
  | { type: 'shieldBreak' }
  | { type: 'comboBank'; points: number }
  | { type: 'zenRescue' }
  | { type: 'complete' }
  | { type: 'fall' };

export interface RunState {
  mode: GameMode;
  phase: RunPhase;
  worldId: WorldId;
  stageId: string | null;
  stageName: string;
  stageSubtitle: string;
  stageLength: number;
  baseSpeed: number;
  zenMode: boolean;
  time: number;
  distance: number;
  score: number;
  kills: number;
  parries: number;
  peakCombo: number;
  comboPoints: number;
  comboMultiplier: number;
  comboTimer: number;
  shardsCollected: number;
  totalShards: number;
  shardGoal: number;
  shardStreak: number;
  shardStreakTimer: number;
  ringChain: number;
  ringChainTimer: number;
  trickCombo: number;
  trickComboTimer: number;
  somersaultsLanded: number;
  flow: number;
  peakFlow: number;
  overdrive: boolean;
  overdriveTimer: number;
  skyCycle: number;
  lightPulse: number;
  hitstopTimer: number;
  slowMoTimer?: number;
  runner: RunnerState;
  scarf: ScarfNode[];
  camera: CameraState;
  spans: TerrainSpan[];
  structures: WorldStructure[];
  enemies: WorldEnemy[];
  orbs: EnergyOrb[];
  orbCursor: number;
  slashes: SlashArc[];
  slashCursor: number;
  shards: LightShard[];
  landmarks: ScenicLandmark[];
  particles: AmbientParticle[];
  particleCursor: number;
  afterimages: HeroAfterimage[];
  afterimageCursor: number;
  birds: AmbientBird[];
  birdCursor: number;
  shootingStars: ShootingStar[];
  whispers: CalligraphicWhisper[];
  whisperCursor: number;
  damageNumbers?: DamageNumber[];
  damageNumberCursor?: number;
  ghostPlayback: GhostSample[] | null;
  ghostRecording: GhostSample[];
  ghostRecordTimer: number;
  events: AudioEvent[];
  endlessCursorX: number;
  endlessCursorY: number;
  endlessNextId: number;
  isTitleDemo: boolean;
  completeGlideTimer: number;
}

export interface StageRecord {
  completed: boolean;
  bestShards: number;
  bestFlow: number;
  stars: number;
}

export interface SaveData {
  muted: boolean;
  zenMode: boolean;
  lastWorldId: WorldId;
  lastStageId: string;
  stages: Record<string, StageRecord>;
  ghosts: Record<string, GhostSample[]>;
  endlessBestDistance: number;
  endlessBestShards: number;
}

export interface HudSnapshot {
  phase: RunPhase;
  mode: GameMode;
  worldId: WorldId;
  stageId: string | null;
  stageName: string;
  stageSubtitle: string;
  zenMode: boolean;
  progress: number;
  distance: number;
  score: number;
  kills: number;
  parries: number;
  peakCombo: number;
  comboPoints: number;
  comboMultiplier: number;
  shardsCollected: number;
  shardGoal: number;
  flow: number;
  peakFlow: number;
  overdrive: boolean;
  shieldPips: number;
  maxShieldPips: number;
  hasShield: boolean;
  trickCombo: number;
  somersaultsLanded: number;
  starsEarned: number;
  dashReady: boolean;
  gliding: boolean;
  activeBoss?: {
    name: string;
    hp: number;
    maxHp: number;
    enraged: boolean;
  } | null;
}
