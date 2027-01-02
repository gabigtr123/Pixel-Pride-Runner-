export type RoomId =
  | 'ramparts'
  | 'courtyard'
  | 'belltower'
  | 'shrine'
  | 'wardens'
  | 'throne';

export type GamePhase = 'title' | 'playing' | 'shrine' | 'paused' | 'victory' | 'dead';

export type TileKind = 'empty' | 'solid' | 'platform' | 'spike';

export type RelicId = 'ember_edge' | 'phantom_cloak' | 'aegis_sigil' | 'sundrinker_fang';

export interface RelicDef {
  id: RelicId;
  name: string;
  cost: number;
  tagline: string;
  description: string;
  accent: string;
}

export interface RoomExit {
  side: 'left' | 'right';
  targetRoom: RoomId;
  targetSpawnX: number;
  targetSpawnY: number;
}

export interface TorchProp {
  x: number;
  y: number;
}

export interface ChestState {
  id: string;
  x: number;
  y: number;
  opened: boolean;
  rewardShards: number;
  rewardRelic?: RelicId;
}

export interface ShrineState {
  x: number;
  y: number;
  lit: boolean;
}

export type EnemyArchetype = 'swordsman' | 'archer' | 'brute' | 'sunking';

export interface EnemySpawn {
  id: string;
  kind: EnemyArchetype;
  x: number;
  y: number;
  patrolMinX: number;
  patrolMaxX: number;
}

export interface RoomTemplate {
  id: RoomId;
  name: string;
  subtitle: string;
  mapX: number;
  mapY: number;
  biomeTone: 'sunset' | 'twilight' | 'sanctum' | 'throne';
  /** ASCII rows from TOP to BOTTOM. Each character is 1.0m x 1.0m. */
  grid: string[];
  exits: RoomExit[];
  defaultSpawnX: number;
  defaultSpawnY: number;
}

export interface ParsedRoom {
  id: RoomId;
  name: string;
  subtitle: string;
  mapX: number;
  mapY: number;
  biomeTone: RoomTemplate['biomeTone'];
  width: number;
  height: number;
  /** Row-major tiles where y=0 is bottom row, y=height-1 is top row. */
  tiles: TileKind[];
  torches: TorchProp[];
  chests: ChestState[];
  shrine: ShrineState | null;
  enemySpawns: EnemySpawn[];
  exits: RoomExit[];
  defaultSpawnX: number;
  defaultSpawnY: number;
}

export interface InputState {
  moveX: number; // -1, 0, +1
  downHeld: boolean;
  jumpHeld: boolean;
  jumpPressed: boolean;
  attackPressed: boolean;
  dodgePressed: boolean;
  parryPressed: boolean;
  healPressed: boolean;
  interactPressed: boolean;
}

export type PlayerAction =
  | 'idle'
  | 'run'
  | 'jump'
  | 'fall'
  | 'wallSlide'
  | 'dodge'
  | 'attack'
  | 'pogo'
  | 'parry'
  | 'heal'
  | 'hurt';

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  facing: 1 | -1;
  grounded: boolean;
  onPlatform: boolean;
  wallTouch: -1 | 0 | 1; // -1 touching wall on left, +1 on right
  jumpsLeft: number;
  coyoteTimer: number;
  jumpBufferTimer: number;
  dropThroughTimer: number;
  safeX: number;
  safeY: number;

  // Vitality & Resources
  hp: number;
  maxHp: number;
  flasks: number;
  maxFlasks: number;
  soulShards: number;

  // Combat & Action Timers
  action: PlayerAction;
  attackTimer: number;
  attackCooldown: number;
  attackCombo: 0 | 1 | 2; // 0=horizontal, 1=rising, 2=heavy finisher
  comboWindowTimer: number;
  attackSwingId: number;
  isPogoAttack: boolean;
  dodgeTimer: number;
  dodgeCooldown: number;
  parryTimer: number;
  parryCooldown: number;
  parrySuccessTimer: number;
  invulnTimer: number;
  hurtTimer: number;
  healTimer: number;
  runCycle: number;
}

export type EnemyAiState =
  | 'patrol'
  | 'chase'
  | 'windup'
  | 'attack'
  | 'recover'
  | 'stagger'
  | 'leap'
  | 'dead';

export interface EnemyState {
  id: string;
  kind: EnemyArchetype;
  isBoss: boolean;
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  facing: 1 | -1;
  grounded: boolean;
  patrolMinX: number;
  patrolMaxX: number;

  hp: number;
  maxHp: number;
  poise: number;
  maxPoise: number;
  alive: boolean;
  phase2: boolean;

  aiState: EnemyAiState;
  stateTimer: number;
  attackCooldown: number;
  attackPattern: number;
  hitFlashTimer: number;
  deathTimer: number;
  lastHitSwingId: number;
  animTime: number;
  didHitThisSwing: boolean;
}

export interface ProjectileState {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  fromPlayer: boolean;
  damage: number;
  life: number;
  color: string;
}

export interface SlashVfx {
  active: boolean;
  x: number;
  y: number;
  facing: 1 | -1;
  combo: 0 | 1 | 2;
  isPogo: boolean;
  life: number;
  maxLife: number;
  color: string;
}

export interface Particle3D {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  gravity: number;
}

export interface DamagePopup {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  crit: boolean;
  color: string;
  life: number;
  maxLife: number;
}

export interface Camera3DState {
  x: number;
  y: number;
  shake: number;
  flash: number;
}

export type AudioEvent =
  | { type: 'jump' }
  | { type: 'land' }
  | { type: 'slash'; combo: number }
  | { type: 'hit'; crit: boolean }
  | { type: 'parry' }
  | { type: 'dodge' }
  | { type: 'hurt' }
  | { type: 'heal' }
  | { type: 'kill'; isBoss: boolean }
  | { type: 'chest' }
  | { type: 'shrine' }
  | { type: 'bossRoar' };

export interface GameState {
  phase: GamePhase;
  time: number;
  hitstopTimer: number;
  slowMoTimer: number;
  roomId: RoomId;
  room: ParsedRoom;
  visitedRooms: RoomId[];
  clearedRooms: RoomId[];
  openedChests: string[];
  relics: RelicId[];
  checkpointRoomId: RoomId;
  checkpointX: number;
  checkpointY: number;

  player: PlayerState;
  enemies: EnemyState[];
  projectiles: ProjectileState[];
  slashes: SlashVfx[];
  particles: Particle3D[];
  popups: DamagePopup[];
  camera: Camera3DState;
  events: AudioEvent[];

  kills: number;
  parries: number;
  bossDefeated: boolean;
  roomBannerTimer: number;
  interactHint: string | null;
}

export interface HudSnapshot {
  phase: GamePhase;
  roomId: RoomId;
  roomName: string;
  roomSubtitle: string;
  roomBannerAlpha: number;
  hp: number;
  maxHp: number;
  flasks: number;
  maxFlasks: number;
  soulShards: number;
  dodgeReadyRatio: number;
  parryReady: boolean;
  relics: RelicId[];
  visitedRooms: RoomId[];
  kills: number;
  parries: number;
  time: number;
  interactHint: string | null;
  activeBoss: {
    name: string;
    hp: number;
    maxHp: number;
    phase2: boolean;
  } | null;
}
