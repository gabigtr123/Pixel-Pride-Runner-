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
  | 'arch'      // Architectural archway: slide under OR land & run on top terrace
  | 'platform'  // Elevated Monument Valley arched stone viaduct with colonnade
  | 'gate'      // Luminous Light Gate: resets air-dash, boosts speed & flow
  | 'ribbon'    // Flowing luminous aerial ribbon rail (World 2 signature)
  | 'monolith'  // Etched stone wall-kick obelisk (World 3 signature)
  | 'barrier'   // Translucent crystal prism: jump over OR light-dash / overdrive to shatter
  | 'hazard'    // Dark geometric obsidian thorns (near-miss grazeable!)
  | 'updraft'   // Shimmering vertical wind column that lifts gliding travelers high
  | 'bridge'    // Ancient sandstone slab that gracefully crumbles after passage
  | 'bounce'    // Luminous architectural lotus resonance pad: launches sky-high for flips!
  | 'ring'      // Floating golden harmonic speed ring: chainable aerial trajectory boost!
  | 'banner';   // Interactive silk prayer banner / temple lantern awakened as you glide past!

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
  grazed?: boolean;
  /** Crumble bridge runtime state */
  collapseTimer?: number;
  collapsed?: boolean;
  fallOffset?: number;
  /** Interactive banner ripple energy (0..1) */
  ripple?: number;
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
  spinCount: number;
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
  /** Subtle dynamic warp kick when threading speed rings or activating Overdrive (0..1). */
  warp: number;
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
  ringChain: number;
  ringChainTimer: number;
  trickCombo: number;
  trickComboTimer: number;
  somersaultsLanded: number;
  /** Smooth 0..1 luminous flow state (drives scarf, lighting, camera & orchestra). */
  flow: number;
  peakFlow: number;
  /** Radiant Overdrive active when flow >= 0.85 (smashes hazards, blazing comet scarf!). */
  overdrive: boolean;
  overdriveTimer: number;
  /** 0..1 day-to-night cycle phase (fixed per stage or smoothly cycling in Endless). */
  skyCycle: number;
  /** Subtle luminous screen bloom pulse on major moments (0..1). */
  lightPulse: number;
  /** Brief tactile freeze (seconds) on crystal shatter / bounce / near-miss. */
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
  shootingStars: ShootingStar[];
  whispers: CalligraphicWhisper[];
  whisperCursor: number;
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
  overdrive: boolean;
  trickCombo: number;
  somersaultsLanded: number;
  starsEarned: number;
  dashReady: boolean;
  gliding: boolean;
}
