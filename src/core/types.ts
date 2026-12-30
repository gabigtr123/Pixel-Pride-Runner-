export type WorldId = 'dunes' | 'sanctum' | 'observatory';

export type RenderDimension = '2d' | '3d';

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
  | 'arch'      // Low archway: slide under OR land & run on top terrace
  | 'platform'  // Elevated Monument Valley stone viaduct with pillars
  | 'gate'      // Luminous Light Gate: resets air-dash, boosts speed & flow
  | 'ribbon'    // Flowing luminous aerial ribbon rail (World 2 signature)
  | 'monolith'  // Etched stone wall-kick obelisk (World 3 signature)
  | 'barrier'   // Translucent crystal prism: jump over OR light-dash to shatter
  | 'hazard'    // Clean dark geometric thorn cluster flush on terrain
  | 'updraft'   // Shimmering vertical wind column that lifts gliding travelers high
  | 'bridge';   // Ancient sandstone slab that gracefully crumbles after passage

export interface WorldStructure {
  id: number;
  kind: StructureKind;
  x: number;
  /** Bottom / anchor elevation in meters (world Y). */
  y: number;
  width: number;
  height: number;
  /** Optional end elevation for sloped ribbons or stepped platforms. */
  endY?: number;
  /** Optional clearance below an arch lintel (meters). */
  clearance?: number;
  /** Runtime flags (mutated safely per run). */
  triggered?: boolean;
  shattered?: boolean;
  shatterTime?: number;
  /** Crumble bridge runtime state */
  collapseTimer?: number;
  collapsed?: boolean;
  fallOffset?: number;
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
  kind: 'dust' | 'spark' | 'shard' | 'ring' | 'wind';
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

export interface GhostSample {
  t: number;
  x: number;
  y: number;
  sliding: number; // 0 or 1
  gliding: number; // 0 or 1
}

export interface InputState {
  jumpHeld: boolean;
  jumpPressed: boolean;
  diveHeld: boolean;
  dashPressed: boolean;
}

export interface RunnerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  grounded: boolean;
  groundSlope: number;
  sliding: boolean;
  diving: boolean;
  gliding: boolean;
  inUpdraft: boolean;
  dashing: boolean;
  dashTimer: number;
  dashCooldown: number;
  grinding: boolean;
  grindStructureId: number | null;
  jumpsUsed: number;
  coyoteTimer: number;
  jumpBufferTimer: number;
  dashBufferTimer: number;
  /** Visual articulation & aerial mastery */
  runPhase: number;
  leanAngle: number;
  spinAngle: number;
  spinArmed: boolean;
  spinCompleted: boolean;
  squashX: number;
  squashY: number;
  invulnTimer: number;
  wallKickTimer: number;
  zenRescueTimer: number;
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
  /** Vertical world span in meters visible on screen (smaller = zoomed in). */
  viewHeight: number;
  shake: number;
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
  shards: LightShard[];
  /** Scenic background ruins/monoliths (purely visual). */
  landmarks: ScenicLandmark[];
}

export interface ScenicLandmark {
  x: number;
  y: number;
  kind: 'spire' | 'ruinArch' | 'obelisk' | 'aqueduct' | 'ring' | 'monolithPair' | 'astrolabe';
  scale: number;
  layer: 'far' | 'mid';
}

export type AudioEvent =
  | { type: 'jump'; second: boolean }
  | { type: 'land'; impact: number }
  | { type: 'dash' }
  | { type: 'gate'; flow: number }
  | { type: 'shard'; streak: number }
  | { type: 'shatter' }
  | { type: 'wallKick' }
  | { type: 'grindStart' }
  | { type: 'somersault' }
  | { type: 'updraft' }
  | { type: 'bridgeCrumble' }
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
  shardsCollected: number;
  totalShards: number;
  shardGoal: number;
  shardStreak: number;
  shardStreakTimer: number;
  somersaultsLanded: number;
  /** Smooth 0..1 luminous flow state (no arcade popups, drives scarf length, camera & audio). */
  flow: number;
  peakFlow: number;
  /** 0..1 day-to-night cycle phase (fixed per stage or smoothly cycling in Endless). */
  skyCycle: number;
  /** Subtle white/warm flash on Light Gate or Sanctum crossing (0..1). */
  lightPulse: number;
  /** Brief tactile freeze (seconds) on Crystal Barrier shatter. */
  hitstopTimer: number;
  runner: RunnerState;
  scarf: ScarfNode[];
  camera: CameraState;
  spans: TerrainSpan[];
  structures: WorldStructure[];
  shards: LightShard[];
  landmarks: ScenicLandmark[];
  particles: AmbientParticle[];
  particleCursor: number;
  birds: AmbientBird[];
  birdCursor: number;
  ghostPlayback: GhostSample[] | null;
  ghostRecording: GhostSample[];
  ghostRecordTimer: number;
  events: AudioEvent[];
  /** Endless generator frontier cursor (world X). */
  endlessCursorX: number;
  endlessCursorY: number;
  endlessNextId: number;
  /** Auto-pilot demo mode when on title screen. */
  isTitleDemo: boolean;
  /** Completion glide timer after passing finishX. */
  completeGlideTimer: number;
}

export interface StageRecord {
  completed: boolean;
  bestShards: number;
  bestFlow: number;
  stars: number; // 1 = completed, 2 = shardGoal, 3 = radiant flow
}

export interface SaveData {
  dimension: RenderDimension;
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
  shardsCollected: number;
  shardGoal: number;
  flow: number;
  peakFlow: number;
  somersaultsLanded: number;
  starsEarned: number;
  dashReady: boolean;
  gliding: boolean;
}
