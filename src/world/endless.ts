import type {
  LightShard,
  RunState,
  ScenicLandmark,
  TerrainKnot,
  WorldEnemy,
  WorldStructure,
} from '../core/types.ts';
import { createTerrainSpan, sampleRibbonY, sampleSpan } from './terrain.ts';

function makeEnemy(
  id: number,
  kind: WorldEnemy['kind'],
  x: number,
  y: number,
  patrolRange = 3.2
): WorldEnemy {
  return {
    id,
    kind,
    x,
    y,
    baseX: x,
    baseY: y,
    vx: kind === 'scarab' ? -3.4 : 0,
    vy: 0,
    width: kind === 'golem' ? 2.0 : kind === 'scarab' ? 1.75 : 1.5,
    height: kind === 'golem' ? 2.6 : kind === 'scarab' ? 1.25 : 1.5,
    alive: true,
    hitAnim: 0,
    patrolRange,
    fireCooldown: 1.2,
    telegraphTimer: 0,
    phase: (x * 0.31) % (Math.PI * 2),
  };
}

/**
 * Deterministic lightweight PRNG so Endless Horizon feels sculpted and rhythmic
 * rather than chaotic random noise.
 */
function seededHash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function addShardArc(
  shards: LightShard[],
  nextId: () => number,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  peakBoost: number,
  count: number
): void {
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const x = x0 + (x1 - x0) * t;
    const arch = 4 * t * (1 - t) * peakBoost;
    const y = y0 + (y1 - y0) * t + arch;
    shards.push({
      id: nextId(),
      x,
      y,
      collected: false,
      collectAnim: 0,
      phase: i * 0.55,
    });
  }
}

/**
 * Appends one handcrafted rhythmic terrain set-piece to an Endless or Title-Demo run.
 * Every chunk guarantees jumpable chasms, clean sightlines, and graceful elevation flow.
 */
export function appendEndlessChunk(state: RunState, calmDemo: boolean): void {
  const allocId = (): number => state.endlessNextId++;
  const startX = state.endlessCursorX;
  const startY = state.endlessCursorY;
  const chunkIndex = Math.floor(startX / 55);
  const roll = seededHash(chunkIndex + (calmDemo ? 13 : 37));

  const newStructures: WorldStructure[] = [];
  const newEnemies: WorldEnemy[] = [];
  const newShards: LightShard[] = [];
  const newLandmarks: ScenicLandmark[] = [];

  // Populate rich multi-plane landmarks (far temple domes, mid waterfalls/astrolabes/cypress, occasional fore silhouette)
  const midKinds: ScenicLandmark['kind'][] = [
    'astrolabe',
    'waterfall',
    'aqueduct',
    'cypress',
    'ruinArch',
    'monolithPair',
  ];
  const farKinds: ScenicLandmark['kind'][] = ['templeDome', 'spire', 'obelisk', 'aqueduct'];

  newLandmarks.push({
    x: startX + 16 + roll * 10,
    y: startY - 1.4,
    kind: midKinds[Math.abs(chunkIndex) % midKinds.length],
    scale: 0.92 + seededHash(chunkIndex * 3 + 7) * 0.45,
    layer: 'mid',
  });
  newLandmarks.push({
    x: startX + 44 + roll * 12,
    y: startY - 1.8,
    kind: farKinds[Math.abs(chunkIndex + 1) % farKinds.length],
    scale: 1.05 + seededHash(chunkIndex * 5 + 11) * 0.45,
    layer: 'far',
  });
  if (chunkIndex % 2 === 0) {
    newLandmarks.push({
      x: startX + 34,
      y: startY - 3.6,
      kind: 'spire',
      scale: 0.9,
      layer: 'fore',
    });
  }

  if (calmDemo) {
    // Lush sweeping title-screen vista with fluttering banners, temple arch & golden shards
    const len = 64;
    const knots: TerrainKnot[] = [
      { x: startX, y: startY },
      { x: startX + 16, y: startY + 2.2 },
      { x: startX + 34, y: startY - 2.6 },
      { x: startX + 50, y: startY + 0.6 },
      { x: startX + len, y: startY - 1.4 },
    ];
    const span = createTerrainSpan(allocId(), knots);
    state.spans.push(span);

    // Interactive banners lining the ridge
    for (let k = 0; k < 3; k++) {
      const bx = startX + 10 + k * 19;
      newStructures.push({
        id: allocId(),
        kind: 'banner',
        x: bx,
        y: sampleSpan(span, bx).y,
        width: 0.8,
        height: 3.4,
        ripple: 0,
      });
    }

    const archX = startX + 24;
    const archY = sampleSpan(span, archX).y;
    newStructures.push({
      id: allocId(),
      kind: 'arch',
      x: archX,
      y: archY,
      width: 6.5,
      height: 2.5,
      clearance: 1.25,
    });
    addShardArc(newShards, allocId, startX + 36, startX + 48, startY - 0.6, startY + 1.8, 1.8, 5);

    state.structures.push(...newStructures);
    state.shards.push(...newShards);
    state.landmarks.push(...newLandmarks);
    state.endlessCursorX = startX + len;
    state.endlessCursorY = knots[knots.length - 1].y;
    return;
  }

  // Choose from 8 exhilarating sculptural set-pieces for Endless Horizon
  const pattern = Math.abs(chunkIndex) % 8;

  if (pattern === 0) {
    // 1. Downhill Dune Dive + Sentinel Drone + Scarab + Golem
    const len = 68;
    const knots: TerrainKnot[] = [
      { x: startX, y: startY },
      { x: startX + 14, y: startY + 2.2 },
      { x: startX + 36, y: startY - 4.8 },
      { x: startX + 52, y: startY - 3.8 },
      { x: startX + len, y: startY - 2.0 },
    ];
    const span = createTerrainSpan(allocId(), knots);
    state.spans.push(span);

    const bX = startX + 24;
    const bY = sampleSpan(span, bX).y;
    newStructures.push({
      id: allocId(),
      kind: 'barrier',
      x: bX,
      y: bY,
      width: 1.15,
      height: 2.4,
    });
    newEnemies.push(makeEnemy(allocId(), 'drone', startX + 32, sampleSpan(span, startX + 32).y + 2.2));
    newEnemies.push(makeEnemy(allocId(), 'scarab', startX + 46, sampleSpan(span, startX + 46).y));
    newEnemies.push(makeEnemy(allocId(), 'golem', startX + 58, sampleSpan(span, startX + 58).y + 2.1));

    const gX = startX + 44;
    const gY = sampleSpan(span, gX).y + 2.8;
    newStructures.push({
      id: allocId(),
      kind: 'gate',
      x: gX,
      y: gY,
      width: 1.4,
      height: 3.4,
    });
    addShardArc(newShards, allocId, startX + 15, startX + 34, startY + 3.0, startY - 2.8, 1.4, 6);

    state.endlessCursorX = startX + len;
    state.endlessCursorY = knots[knots.length - 1].y;
  } else if (pattern === 1) {
    // 2. Chasm Leap with Luminous Ribbon Rail + Elevated Sanctum Viaduct
    const gap = 14;
    const landX = startX + 16 + gap;
    const landY = startY - 1.2;

    const spanA = createTerrainSpan(allocId(), [
      { x: startX, y: startY },
      { x: startX + 16, y: startY + 1.2 },
    ]);
    const spanB = createTerrainSpan(allocId(), [
      { x: landX, y: landY },
      { x: landX + 22, y: landY - 0.6 },
      { x: landX + 40, y: landY + 0.8 },
    ]);
    state.spans.push(spanA, spanB);

    // Ribbon across the chasm
    const rX = startX + 14.5;
    const rW = gap + 3.0;
    const rY0 = startY + 2.8;
    const rY1 = landY + 2.6;
    newStructures.push({
      id: allocId(),
      kind: 'ribbon',
      x: rX,
      y: rY0,
      width: rW,
      height: 0.4,
      endY: rY1,
    });

    for (let i = 0; i < 6; i++) {
      const sx = rX + 1.2 + (rW - 2.4) * (i / 5);
      const ry = sampleRibbonY(rX, rY0, rW, rY1, sx).y + 1.1;
      newShards.push({ id: allocId(), x: sx, y: ry, collected: false, collectAnim: 0, phase: i * 0.5 });
    }

    // Elevated Monument Valley viaduct on the landing span
    const platX = landX + 10;
    const platY = sampleSpan(spanB, platX + 7).y + 2.9;
    newStructures.push({
      id: allocId(),
      kind: 'platform',
      x: platX,
      y: platY,
      width: 14,
      height: 0.85,
    });
    // Ground hazard underneath to reward taking the high terrace (or jumping clean)
    const hzX = landX + 16;
    newStructures.push({
      id: allocId(),
      kind: 'hazard',
      x: hzX,
      y: sampleSpan(spanB, hzX).y,
      width: 2.0,
      height: 1.25,
    });

    state.endlessCursorX = landX + 40;
    state.endlessCursorY = landY + 0.8;
  } else if (pattern === 2) {
    // 3. Dual-Route Temple Archways (Slide Under OR Run Over Top!)
    const len = 64;
    const knots: TerrainKnot[] = [
      { x: startX, y: startY },
      { x: startX + 20, y: startY - 1.8 },
      { x: startX + 42, y: startY - 2.2 },
      { x: startX + len, y: startY - 0.8 },
    ];
    const span = createTerrainSpan(allocId(), knots);
    state.spans.push(span);

    const a1X = startX + 15;
    const a1Y = sampleSpan(span, a1X + 4).y;
    newStructures.push({
      id: allocId(),
      kind: 'arch',
      x: a1X,
      y: a1Y,
      width: 8.5,
      height: 2.5,
      clearance: 1.18,
    });
    addShardArc(newShards, allocId, a1X + 1, a1X + 7.5, a1Y + 0.55, a1Y + 0.55, 0, 4);

    const a2X = startX + 36;
    const a2Y = sampleSpan(span, a2X + 4.5).y;
    newStructures.push({
      id: allocId(),
      kind: 'arch',
      x: a2X,
      y: a2Y,
      width: 9.5,
      height: 2.5,
      clearance: 1.18,
    });
    // High-route shards above the second arch
    addShardArc(newShards, allocId, a2X + 1, a2X + 8.5, a2Y + 3.4, a2Y + 3.4, 0.7, 4);

    state.endlessCursorX = startX + len;
    state.endlessCursorY = knots[knots.length - 1].y;
  } else if (pattern === 3) {
    // 4. Observatory Monolith Wall-Kick Ascent + Sky Gate
    const len = 66;
    const knots: TerrainKnot[] = [
      { x: startX, y: startY },
      { x: startX + 24, y: startY - 0.5 },
      { x: startX + 44, y: startY + 2.4 },
      { x: startX + len, y: startY + 1.0 },
    ];
    const span = createTerrainSpan(allocId(), knots);
    state.spans.push(span);

    const mX = startX + 18;
    const mY = sampleSpan(span, mX).y;
    newStructures.push({
      id: allocId(),
      kind: 'monolith',
      x: mX,
      y: mY,
      width: 1.8,
      height: 4.8,
    });

    const gX = startX + 29;
    const gY = mY + 5.0;
    newStructures.push({
      id: allocId(),
      kind: 'gate',
      x: gX,
      y: gY,
      width: 1.4,
      height: 3.4,
    });
    addShardArc(newShards, allocId, startX + 21, startX + 38, mY + 4.8, mY + 4.2, 2.2, 6);

    const hzX = startX + 48;
    newStructures.push({
      id: allocId(),
      kind: 'hazard',
      x: hzX,
      y: sampleSpan(span, hzX).y,
      width: 2.0,
      height: 1.25,
    });

    state.endlessCursorX = startX + len;
    state.endlessCursorY = knots[knots.length - 1].y;
  } else if (pattern === 4) {
    // 5. Twin Step-Chasm + Light Gate Glide
    const spanA = createTerrainSpan(allocId(), [
      { x: startX, y: startY },
      { x: startX + 18, y: startY + 0.8 },
    ]);
    const midX = startX + 29;
    const midY = startY + 1.8;
    const spanB = createTerrainSpan(allocId(), [
      { x: midX, y: midY },
      { x: midX + 14, y: midY - 0.6 },
    ]);
    const endStartX = midX + 25;
    const endStartY = midY - 2.4;
    const spanC = createTerrainSpan(allocId(), [
      { x: endStartX, y: endStartY },
      { x: endStartX + 24, y: endStartY - 1.0 },
    ]);
    state.spans.push(spanA, spanB, spanC);

    newStructures.push({
      id: allocId(),
      kind: 'gate',
      x: startX + 23.5,
      y: startY + 3.0,
      width: 1.4,
      height: 3.4,
    });
    addShardArc(newShards, allocId, midX + 13, endStartX + 3, midY + 1.2, endStartY + 1.4, 2.6, 5);

    state.endlessCursorX = endStartX + 24;
    state.endlessCursorY = endStartY - 1.0;
  } else if (pattern === 5) {
    // 6. Canyon Updraft + Ancient Sandstone Crumble Bridge Sky Crossing
    const spanA = createTerrainSpan(allocId(), [
      { x: startX, y: startY },
      { x: startX + 18, y: startY - 1.2 },
    ]);
    const bridgeX = startX + 20;
    const bridgeY = startY - 1.9;
    const landX = startX + 42;
    const landY = startY + 1.6;
    const spanB = createTerrainSpan(allocId(), [
      { x: landX, y: landY },
      { x: landX + 28, y: landY - 1.4 },
    ]);
    state.spans.push(spanA, spanB);

    newStructures.push({
      id: allocId(),
      kind: 'bridge',
      x: bridgeX,
      y: bridgeY,
      width: 10.5,
      height: 0.72,
    });
    newStructures.push({
      id: allocId(),
      kind: 'updraft',
      x: startX + 33,
      y: startY - 5.5,
      width: 6.0,
      height: 14.5,
    });
    addShardArc(newShards, allocId, startX + 31, landX + 6, startY + 1.4, landY + 2.2, 3.2, 6);

    state.endlessCursorX = landX + 28;
    state.endlessCursorY = landY - 1.4;
  } else if (pattern === 6) {
    // 7. Resonance Lotus Sky-Vault + 3-Ring Harmonic Aerial Chain!
    const spanA = createTerrainSpan(allocId(), [
      { x: startX, y: startY },
      { x: startX + 22, y: startY - 1.6 },
    ]);
    const landX = startX + 48;
    const landY = startY - 2.0;
    const spanB = createTerrainSpan(allocId(), [
      { x: landX, y: landY },
      { x: landX + 26, y: landY - 0.8 },
    ]);
    state.spans.push(spanA, spanB);

    const padX = startX + 16;
    const padY = sampleSpan(spanA, padX + 1.2).y;
    newStructures.push({
      id: allocId(),
      kind: 'bounce',
      x: padX,
      y: padY,
      width: 2.6,
      height: 0.55,
    });
    // 3 Golden Harmonic Speed Rings arcing across the grand canyon!
    for (let k = 0; k < 3; k++) {
      const rx = startX + 25 + k * 8.5;
      const ry = padY + 4.4 + Math.sin(((k + 0.5) / 3) * Math.PI) * 2.4;
      newStructures.push({
        id: allocId(),
        kind: 'ring',
        x: rx,
        y: ry,
        width: 1.5,
        height: 2.8,
      });
    }
    addShardArc(newShards, allocId, startX + 23, startX + 47, padY + 5.2, landY + 3.0, 2.2, 7);
    newStructures.push({
      id: allocId(),
      kind: 'banner',
      x: landX + 8,
      y: sampleSpan(spanB, landX + 8).y,
      width: 0.8,
      height: 3.4,
      ripple: 0,
    });

    state.endlessCursorX = landX + 26;
    state.endlessCursorY = landY - 0.8;
  } else {
    // 8. Rolling Canyon Boulder Avalanche + Lotus Sky-Launch + Ribbon Grind!
    const len = 72;
    const knots: TerrainKnot[] = [
      { x: startX, y: startY },
      { x: startX + 22, y: startY - 3.6 },
      { x: startX + 44, y: startY - 5.2 },
      { x: startX + len, y: startY - 2.6 },
    ];
    const span = createTerrainSpan(allocId(), knots);
    state.spans.push(span);

    const b1X = startX + 24;
    newStructures.push({
      id: allocId(),
      kind: 'boulder',
      x: b1X,
      y: sampleSpan(span, b1X).y,
      width: 1.85,
      height: 1.85,
      vx: -5.8,
      rot: 0,
    });

    const padX = startX + 34;
    const padY = sampleSpan(span, padX + 1.2).y;
    newStructures.push({
      id: allocId(),
      kind: 'bounce',
      x: padX,
      y: padY,
      width: 2.6,
      height: 0.55,
    });

    const b2X = startX + 52;
    newStructures.push({
      id: allocId(),
      kind: 'boulder',
      x: b2X,
      y: sampleSpan(span, b2X).y,
      width: 1.85,
      height: 1.85,
      vx: -6.2,
      rot: 0,
    });

    for (let k = 0; k < 2; k++) {
      const rx = startX + 44 + k * 9.5;
      newStructures.push({
        id: allocId(),
        kind: 'ring',
        x: rx,
        y: padY + 4.4 + k * 0.6,
        width: 1.5,
        height: 2.8,
      });
    }
    addShardArc(newShards, allocId, startX + 14, startX + 32, startY - 0.8, padY + 2.4, 2.0, 5);
    addShardArc(newShards, allocId, startX + 42, startX + 64, padY + 5.2, startY - 0.8, 1.8, 6);

    state.endlessCursorX = startX + len;
    state.endlessCursorY = knots[knots.length - 1].y;
  }

  // Ensure every active Endless chunk has an engaging enemy encounter
  if (pattern !== 0) {
    const enemyKind: WorldEnemy['kind'] =
      pattern % 3 === 1 ? 'golem' : pattern % 3 === 2 ? 'drone' : 'scarab';
    const ex = startX + 30;
    const lastSpan = state.spans[state.spans.length - 1];
    const clampedEx = Math.min(lastSpan.endX - 4, Math.max(lastSpan.startX + 4, ex));
    const gSample = sampleSpan(lastSpan, clampedEx);
    const ey = enemyKind === 'scarab' ? gSample.y : gSample.y + 2.3;
    newEnemies.push(makeEnemy(allocId(), enemyKind, clampedEx, ey));
  }

  state.structures.push(...newStructures);
  state.enemies.push(...newEnemies);
  state.shards.push(...newShards);
  state.landmarks.push(...newLandmarks);

  // Prune far-behind geometry to keep memory O(1) during marathon Endless runs
  const cutoffX = state.runner.x - 90;
  if (state.spans.length > 10) {
    state.spans = state.spans.filter((s) => s.endX > cutoffX);
    state.structures = state.structures.filter((s) => s.x + s.width > cutoffX);
    state.enemies = state.enemies.filter((e) => e.x > cutoffX && (e.alive || e.hitAnim < 0.8));
    state.shards = state.shards.filter((s) => s.x > cutoffX);
    state.landmarks = state.landmarks.filter((l) => l.x > cutoffX - 60);
  }
}
