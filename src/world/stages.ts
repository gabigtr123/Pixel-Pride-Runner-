import type {
  LightShard,
  ScenicLandmark,
  StageDefinition,
  TerrainKnot,
  TerrainSpan,
  WorldEnemy,
  WorldId,
  WorldStructure,
} from '../core/types.ts';
import { createTerrainSpan, sampleRibbonY, sampleTerrain } from './terrain.ts';

/**
 * Handcrafted Stage Authoring DSL:
 * Lets every stage read like a musical score of elevation curves, chasms,
 * arches, viaducts, ribbon rails, monoliths, crystal barriers, enemies, and shard arcs.
 */
class StageBuilder {
  private idCounter = 1;
  private spans: TerrainSpan[] = [];
  private structures: WorldStructure[] = [];
  private enemies: WorldEnemy[] = [];
  private shards: LightShard[] = [];
  private landmarks: ScenicLandmark[] = [];
  private curX = -18;
  private curY = 0;

  private alloc(): number {
    return this.idCounter++;
  }

  /** Starts a continuous sculpted terrain span from current cursor. */
  span(offsets: Array<[dx: number, dy: number]>): this {
    const knots: TerrainKnot[] = [{ x: this.curX, y: this.curY }];
    let x = this.curX;
    let y = this.curY;
    for (const [dx, dy] of offsets) {
      x += dx;
      y += dy;
      knots.push({ x, y });
    }
    this.spans.push(createTerrainSpan(this.alloc(), knots));
    this.curX = x;
    this.curY = y;
    return this;
  }

  /** Leaves a clean architectural chasm gap and shifts elevation for the next span. */
  chasm(width: number, dy = 0): this {
    this.curX += width;
    this.curY += dy;
    return this;
  }

  groundY(x: number): number {
    const s = sampleTerrain(this.spans, x);
    return s.solid ? s.y : this.curY;
  }

  arch(x: number, width = 8.5, clearance = 1.2): this {
    const y = this.groundY(x + width * 0.5);
    this.structures.push({
      id: this.alloc(),
      kind: 'arch',
      x,
      y,
      width,
      height: clearance + 1.35,
      clearance,
    });
    return this;
  }

  platform(x: number, yOffset: number, width = 12, absY?: number): this {
    const y = absY !== undefined ? absY : this.groundY(x + width * 0.5) + yOffset;
    this.structures.push({
      id: this.alloc(),
      kind: 'platform',
      x,
      y,
      width,
      height: 0.85,
    });
    return this;
  }

  gate(x: number, yOffset: number, absY?: number): this {
    const y = absY !== undefined ? absY : this.groundY(x) + yOffset;
    this.structures.push({
      id: this.alloc(),
      kind: 'gate',
      x,
      y,
      width: 1.4,
      height: 3.4,
    });
    return this;
  }

  ribbon(x: number, y0: number, width: number, y1 = y0, withShards = true): this {
    this.structures.push({
      id: this.alloc(),
      kind: 'ribbon',
      x,
      y: y0,
      width,
      height: 0.4,
      endY: y1,
    });
    if (withShards) {
      const count = Math.max(4, Math.min(7, Math.floor(width / 2.8)));
      for (let i = 0; i < count; i++) {
        const sx = x + 1.2 + ((width - 2.4) * i) / Math.max(1, count - 1);
        const ry = sampleRibbonY(x, y0, width, y1, sx).y + 1.05;
        this.shards.push({
          id: this.alloc(),
          x: sx,
          y: ry,
          collected: false,
          collectAnim: 0,
          phase: i * 0.55,
        });
      }
    }
    return this;
  }

  monolith(x: number, height = 4.8): this {
    const y = this.groundY(x);
    this.structures.push({
      id: this.alloc(),
      kind: 'monolith',
      x,
      y,
      width: 1.8,
      height,
    });
    return this;
  }

  barrier(x: number, height = 2.4): this {
    const y = this.groundY(x);
    this.structures.push({
      id: this.alloc(),
      kind: 'barrier',
      x,
      y,
      width: 1.15,
      height,
    });
    return this;
  }

  hazard(x: number, width = 2.0): this {
    const y = this.groundY(x + width * 0.5);
    this.structures.push({
      id: this.alloc(),
      kind: 'hazard',
      x,
      y,
      width,
      height: 1.2,
    });
    return this;
  }

  updraft(x: number, width = 5.5, height = 13.5, absY?: number): this {
    const y = absY !== undefined ? absY : this.groundY(x) - 3.5;
    this.structures.push({
      id: this.alloc(),
      kind: 'updraft',
      x,
      y,
      width,
      height,
    });
    return this;
  }

  bridge(x: number, width = 10.5, absY?: number): this {
    const y = absY !== undefined ? absY : this.groundY(x - 1) - 0.7;
    this.structures.push({
      id: this.alloc(),
      kind: 'bridge',
      x,
      y,
      width,
      height: 0.72,
    });
    return this;
  }

  bounce(x: number): this {
    const y = this.groundY(x + 1.2);
    this.structures.push({
      id: this.alloc(),
      kind: 'bounce',
      x,
      y,
      width: 2.6,
      height: 0.55,
    });
    return this;
  }

  boulder(x: number, vx = -5.4): this {
    const y = this.groundY(x + 0.9);
    this.structures.push({
      id: this.alloc(),
      kind: 'boulder',
      x,
      y,
      width: 1.85,
      height: 1.85,
      vx,
      rot: 0,
    });
    return this;
  }

  ringChain(x0: number, y0: number, count = 3, spacing = 7.5, arcPeak = 2.0): this {
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      const rx = x0 + i * spacing;
      const ry = y0 + 4 * t * (1 - t) * arcPeak;
      this.structures.push({
        id: this.alloc(),
        kind: 'ring',
        x: rx,
        y: ry,
        width: 1.5,
        height: 2.8,
      });
    }
    return this;
  }

  banner(x: number): this {
    const s = sampleTerrain(this.spans, x);
    if (!s.solid) return this;
    const tooClose = this.structures.some(
      (st) =>
        (st.kind === 'arch' || st.kind === 'monolith' || st.kind === 'platform' || st.kind === 'barrier') &&
        x >= st.x - 2.8 &&
        x <= st.x + st.width + 2.8
    );
    if (tooClose) return this;
    this.structures.push({
      id: this.alloc(),
      kind: 'banner',
      x,
      y: s.y,
      width: 0.8,
      height: 3.4,
      ripple: 0,
    });
    return this;
  }

  shardArc(x0: number, x1: number, yOff0: number, yOff1: number, peak = 1.6, count = 5): this {
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      const x = x0 + (x1 - x0) * t;
      const base = this.groundY(x);
      const y = base + yOff0 + (yOff1 - yOff0) * t + 4 * t * (1 - t) * peak;
      this.shards.push({
        id: this.alloc(),
        x,
        y,
        collected: false,
        collectAnim: 0,
        phase: i * 0.5,
      });
    }
    return this;
  }

  shardArcAbs(x0: number, x1: number, y0: number, y1: number, peak = 2.2, count = 5): this {
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      const x = x0 + (x1 - x0) * t;
      const y = y0 + (y1 - y0) * t + 4 * t * (1 - t) * peak;
      this.shards.push({
        id: this.alloc(),
        x,
        y,
        collected: false,
        collectAnim: 0,
        phase: i * 0.5,
      });
    }
    return this;
  }

  populateLandmarks(worldId: WorldId, length: number): this {
    const midSets: Record<WorldId, ScenicLandmark['kind'][]> = {
      dunes: ['ruinArch', 'astrolabe', 'cypress', 'obelisk', 'monolithPair'],
      sanctum: ['waterfall', 'aqueduct', 'astrolabe', 'cypress', 'ruinArch'],
      observatory: ['astrolabe', 'monolithPair', 'waterfall', 'ring', 'obelisk'],
    };
    const farSets: Record<WorldId, ScenicLandmark['kind'][]> = {
      dunes: ['templeDome', 'spire', 'obelisk', 'aqueduct'],
      sanctum: ['templeDome', 'aqueduct', 'spire', 'ring'],
      observatory: ['templeDome', 'spire', 'monolithPair', 'obelisk'],
    };
    const mids = midSets[worldId];
    const fars = farSets[worldId];

    for (let x = 18; x < length + 70; x += 24) {
      const idx = Math.floor(x / 24);
      const gy = this.groundY(Math.min(x, length));
      this.landmarks.push({
        x,
        y: gy - 1.4,
        kind: mids[idx % mids.length],
        scale: 0.92 + ((idx * 17) % 10) * 0.055,
        layer: 'mid',
      });
      if (idx % 2 === 0) {
        this.landmarks.push({
          x: x + 12,
          y: gy - 1.9,
          kind: fars[idx % fars.length],
          scale: 1.05 + ((idx * 13) % 8) * 0.06,
          layer: 'far',
        });
      }
      if (idx % 3 === 1) {
        this.landmarks.push({
          x: x + 7,
          y: gy - 3.6,
          kind: 'spire',
          scale: 0.9,
          layer: 'fore',
        });
      }
      // Line scenic ridge runs with interactive prayer banners on safe solid ground!
      if (idx % 2 === 0 && x > 14 && x < length - 20) {
        this.banner(x - 3);
      }
    }
    return this;
  }

  drone(x: number, yOffset = 2.6): this {
    const baseY = this.groundY(x) + yOffset;
    this.enemies.push({
      id: this.alloc(),
      kind: 'drone',
      x,
      y: baseY,
      baseX: x,
      baseY,
      vx: 0,
      vy: 0,
      width: 1.5,
      height: 1.5,
      alive: true,
      hitAnim: 0,
      patrolRange: 0,
      fireCooldown: 0,
      telegraphTimer: 0,
      phase: (x * 0.37) % (Math.PI * 2),
    });
    return this;
  }

  scarab(x: number, patrolRange = 3.5): this {
    const y = this.groundY(x);
    this.enemies.push({
      id: this.alloc(),
      kind: 'scarab',
      x,
      y,
      baseX: x,
      baseY: y,
      vx: -3.4,
      vy: 0,
      width: 1.75,
      height: 1.25,
      alive: true,
      hitAnim: 0,
      patrolRange,
      fireCooldown: 0,
      telegraphTimer: 0,
      phase: (x * 0.53) % (Math.PI * 2),
    });
    return this;
  }

  golem(x: number, yOffset = 2.2): this {
    const baseY = this.groundY(x) + yOffset;
    this.enemies.push({
      id: this.alloc(),
      kind: 'golem',
      x,
      y: baseY,
      baseX: x,
      baseY,
      vx: 0,
      vy: 0,
      width: 2.0,
      height: 2.6,
      alive: true,
      hitAnim: 0,
      patrolRange: 0,
      fireCooldown: 1.2,
      telegraphTimer: 0,
      phase: (x * 0.21) % (Math.PI * 2),
    });
    return this;
  }

  boss(x: number, bossName: string, yOffset = 1.9): this {
    const baseY = this.groundY(x) + yOffset;
    this.enemies.push({
      id: this.alloc(),
      kind: 'golem',
      x,
      y: baseY,
      baseX: x,
      baseY,
      vx: 0,
      vy: 0,
      width: 2.5,
      height: 3.1,
      alive: true,
      hitAnim: 0,
      patrolRange: 0,
      fireCooldown: 1.0,
      telegraphTimer: 0,
      phase: (x * 0.21) % (Math.PI * 2),
      maxHp: 180,
      hp: 180,
      isBoss: true,
      bossName,
    });
    return this;
  }

  build(
    id: string,
    worldId: WorldId,
    stageNumber: 1 | 2 | 3,
    name: string,
    subtitle: string,
    baseSpeed: number
  ): StageDefinition {
    const finishX = Math.round(this.curX - 26);
    this.populateLandmarks(worldId, finishX);
    const shardGoal = Math.max(8, Math.floor(this.shards.length * 0.65));
    return {
      id,
      worldId,
      stageNumber,
      name,
      subtitle,
      length: finishX,
      baseSpeed,
      shardGoal,
      spans: this.spans,
      structures: this.structures,
      enemies: this.enemies,
      shards: this.shards,
      landmarks: this.landmarks,
    };
  }
}

function buildDunes1(): StageDefinition {
  const b = new StageBuilder()
    // Compact, tight vertical action-platformer layout (~200m to Sanctum Portal)
    // Span 1 (-18 -> 64): Sunlit promenade & multi-tier ruins
    .span([
      [42, 0],
      [20, -1.6],
      [20, 0.8],
    ])
    // Jumpable 6.2m chasm (64 -> 70.2)
    .chasm(6.2, -0.4)
    // Span 2 (70.2 -> 138): Vertical bridge gauntlet & crystal barrier
    .span([
      [24, -1.2],
      [22, 1.4],
      [21.8, 0],
    ])
    // Jumpable 6.8m chasm (138 -> 144.8)
    .chasm(6.8, 0.2)
    // Span 3 (144.8 -> 226): Boss Arena (155..198) & Sanctum Finish Portal (200)
    .span([
      [24, 0],
      [57.2, 0],
    ]);

  // Act I: Warm-up shards -> Sentinel Drone -> elevated Temple Bridge -> Armored Scarab
  b.shardArc(12, 22, 1.1, 1.1, 0.3, 4)
    .drone(28, 2.1)
    .platform(34, 2.5, 12)
    .shardArc(36, 44, 3.8, 3.8, 0.4, 4)
    .scarab(52, 3.0)
    // Chasm 1 leap + Light Gate
    .gate(67.1, 0, -0.2)
    .shardArcAbs(63, 71, 0.4, 0.0, 2.1, 5)
    // Act II: Crystal Barrier -> Leap Pad onto high Temple Bridge -> aerial Drone + lower Scarab -> Arch
    .barrier(82)
    .bounce(91)
    .platform(97, 2.7, 14)
    .drone(105, 4.2)
    .shardArc(99, 109, 4.1, 4.1, 0.4, 4)
    .scarab(114, 3.0)
    .arch(123, 8.2)
    .shardArc(124, 130, 0.55, 0.55, 0, 4)
    // Chasm 2 leap + Light Gate
    .gate(141.4, 0, -0.2)
    .shardArcAbs(137, 146, 0.2, 0.4, 2.1, 5)
    // Act III: Stage Guardian Boss Arena with tactical upper bridge + SOLAR COLOSSUS!
    .platform(158, 2.6, 11)
    .shardArc(160, 167, 4.0, 4.0, 0.3, 3)
    .boss(182, 'SOLAR COLOSSUS', 1.9);

  return b.build('dunes-1', 'dunes', 1, 'First Light', 'Sunlit Dunes · Stage I', 11.2);
}

function buildDunes2(): StageDefinition {
  const b = new StageBuilder()
    .span([
      [34, 0],
      [34, -5.2],
      [26, -1.0],
      [24, 2.4],
      [30, -4.4],
    ])
    .chasm(7.5, -0.8)
    .span([
      [32, -3.6],
      [28, 1.6],
      [34, -3.8],
      [26, 0],
    ])
    .chasm(7.8, 0.4)
    .span([
      [30, -2.2],
      [34, -4.0],
      [32, 2.2],
      [30, 0],
    ])
    .chasm(8.0, -0.8)
    .span([
      [36, -2.6],
      [30, 1.8],
      [62, 0],
    ]);

  b.shardArc(22, 42, 1.0, 1.0, 0.4, 5)
    .drone(38, 2.2)
    .scarab(54, 3.2)
    .barrier(66)
    .arch(82, 9.0)
    .shardArc(83, 90, 0.55, 0.55, 0, 4)
    .boulder(110, -5.8)
    .bridge(131.5, 6.5, -8.8)
    .gate(134.0, 0, -6.2)
    .shardArcAbs(129, 139, -6.8, -6.4, 2.4, 5)
    // Long downhill momentum dive stretch + Updraft lift to high viaduct
    .barrier(160)
    .golem(168, 2.2)
    .updraft(167, 5.5, 13.5)
    .platform(176, 3.0, 15)
    .scarab(184, 2.8)
    .shardArc(178, 189, 4.4, 4.4, 0.6, 5)
    .arch(212, 9.5)
    .boulder(232, -5.6)
    .barrier(244)
    // Chasm 2
    .gate(261.0, 0, -13.0)
    .shardArcAbs(256, 266, -13.8, -12.6, 2.3, 5)
    // Span 3: fast desert descent with Drone chain + Golem
    .drone(286, 2.4)
    .drone(298, 3.2)
    .arch(314, 8.8)
    .barrier(338)
    .platform(352, 2.9, 14)
    .golem(370, 2.0)
    .boulder(378, -5.8)
    .shardArc(354, 364, 4.4, 4.4, 0.5, 5)
    // Final chasm & Boss Arena before Sanctum
    .gate(395.5, 0, -17.4)
    .scarab(424, 3.5)
    .barrier(436)
    .arch(454, 8.5)
    .boss(486, 'DUNE JUGGERNAUT', 1.9);

  return b.build('dunes-2', 'dunes', 2, 'Amber Descent', 'Sunlit Dunes · Stage II', 11.6);
}

function buildDunes3(): StageDefinition {
  const b = new StageBuilder()
    .span([
      [32, 0],
      [28, -3.6],
      [28, 2.0],
      [30, -3.2],
    ])
    .chasm(7.5, 0.5)
    .span([
      [24, -1.6],
      [26, 2.4],
    ])
    .chasm(7.8, -1.2)
    .span([
      [34, -4.0],
      [32, 1.8],
      [32, -2.4],
    ])
    .chasm(8.0, 0.6)
    .span([
      [32, -2.0],
      [30, 2.6],
      [34, -3.0],
    ])
    .chasm(7.8, -0.6)
    .span([
      [34, 1.4],
      [64, 0],
    ]);

  b.drone(32, 2.2)
    .scarab(46, 3.0)
    .barrier(54)
    .arch(68, 9.0)
    .golem(92, 2.0)
    .gate(103.5, 0, -2.6)
    .shardArcAbs(99, 108, -3.4, -2.2, 2.3, 5)
    // Sky-bridge island
    .platform(120, 2.9, 13)
    .shardArc(122, 131, 4.4, 4.4, 0.4, 4)
    .drone(128, 4.2)
    .bridge(157.5, 6.8, -4.4)
    .gate(161.0, 0, -1.8)
    .shardArcAbs(156, 166, -2.4, -2.6, 2.3, 5)
    // Sweeping dune valley + Updraft lift over twin arches
    .barrier(188)
    .updraft(196, 5.5, 13.5)
    .arch(208, 9.0)
    .arch(226, 9.0)
    .shardArc(210, 233, 3.4, 3.4, 0.5, 6)
    .golem(252, 2.2)
    .gate(267.0, 0, -7.8)
    .shardArcAbs(262, 272, -8.4, -7.0, 2.3, 5)
    // Fourth span
    .platform(290, 2.9, 15)
    .scarab(304, 3.5)
    .barrier(314)
    .boulder(332, -6.2)
    .arch(348, 8.5)
    .drone(364, 2.5)
    .gate(371.0, 0, -9.8)
    .shardArcAbs(366, 376, -10.4, -9.8, 2.4, 5)
    // Sanctum Boss Arena
    .barrier(402)
    .boss(432, 'SUNFIRE SOVEREIGN', 1.9);

  return b.build('dunes-3', 'dunes', 3, 'Solar Spire', 'Sunlit Dunes · Stage III', 12.0);
}

function buildSanctum1(): StageDefinition {
  const b = new StageBuilder()
    .span([
      [34, 0],
      [26, 1.6],
      [28, -1.2],
    ])
    .chasm(16.0, 0.4)
    .span([
      [36, -0.8],
      [28, 2.0],
      [28, 0],
    ])
    .chasm(18.0, -1.0)
    .span([
      [36, 0.6],
      [34, -1.6],
      [26, 1.2],
    ])
    .chasm(17.5, 0.8)
    .span([
      [32, -1.2],
      [34, 1.6],
      [62, 0],
    ]);

  // Clean player-driven opening: Drone -> glowing grind rail over marble chasm -> Winged Sanctum Guardian Golem!
  b.shardArc(16, 26, 1.2, 1.2, 0.4, 4)
    .drone(34, 2.1)
    .platform(42, 2.4, 10)
    .ribbon(52.0, 2.2, 20.0, 2.6, true)
    .golem(78, 2.2)
    // Span 2: Marble arches & viaduct
    .arch(106, 8.8)
    .scarab(120, 3.0)
    .boulder(128, -5.6)
    .platform(142, 2.9, 14)
    .shardArc(144, 154, 4.4, 4.4, 0.4, 4)
    // Ribbon 2 across grand chasm + mid-air Light Gate + Drone
    .ribbon(176.5, 3.4, 21.0, 2.4, true)
    .gate(187, 0, 3.6)
    .drone(198, 3.4)
    // Span 3: dual-route viaduct
    .barrier(218)
    .arch(236, 9.0)
    .golem(254, 2.2)
    .platform(262, 3.0, 15)
    .scarab(269, 2.8)
    // Ribbon 3 soaring into final terrace & Boss Arena
    .ribbon(291.5, 2.8, 20.5, 3.5, true)
    .barrier(332)
    .boulder(348, -5.6)
    .arch(354, 9.0)
    .boss(388, 'TIDEWARDEN', 1.9);

  return b.build('sanctum-1', 'sanctum', 1, 'Cloud Viaduct', 'Azure Sanctum · Stage I', 11.4);
}

function buildSanctum2(): StageDefinition {
  const b = new StageBuilder()
    .span([
      [34, 0],
      [30, -1.8],
      [26, 2.2],
    ])
    .chasm(18.0, 1.0)
    .span([
      [28, 0.4],
      [26, -2.0],
    ])
    .chasm(19.0, -0.6)
    .span([
      [36, -1.0],
      [30, 2.4],
      [26, 0],
    ])
    .chasm(18.5, 1.2)
    .span([
      [32, -1.4],
      [30, 1.8],
    ])
    .chasm(16.0, -0.8)
    .span([
      [32, 0.6],
      [60, 0],
    ]);

  b.arch(34, 8.8)
    .drone(48, 2.4)
    .barrier(58)
    .ribbon(71.0, 2.2, 21.0, 3.2, true)
    .platform(102, 2.9, 14)
    .golem(118, 2.2)
    .gate(132, 0, 2.6)
    .bridge(146.0, 10.5, -0.6)
    .ribbon(143.0, 1.8, 22.0, 1.2, true)
    // Courtyard terraces
    .arch(184, 9.0)
    .updraft(196, 5.5, 13.5)
    .platform(206, 3.0, 16)
    .barrier(214)
    .shardArc(208, 220, 4.5, 4.5, 0.5, 5)
    .scarab(232, 3.2)
    // Elevated Ribbon ascent
    .ribbon(253.5, 3.6, 21.5, 4.8, true)
    .gate(264, 0, 4.6)
    .arch(294, 8.8)
    .golem(310, 2.2)
    .barrier(318)
    // Final aerial ribbon into Sanctum Boss Arena
    .ribbon(334.0, 4.2, 19.0, 3.2, true)
    .platform(366, 2.8, 12)
    .boss(396, 'AZURE SERAPH', 1.9);

  return b.build('sanctum-2', 'sanctum', 2, 'Hanging Gardens', 'Azure Sanctum · Stage II', 11.8);
}

function buildSanctum3(): StageDefinition {
  const b = new StageBuilder()
    .span([
      [32, 0],
      [26, 2.0],
      [24, -1.4],
    ])
    .chasm(19.0, 1.2)
    .span([
      [24, 0.8],
    ])
    .chasm(20.0, -1.0)
    .span([
      [34, -2.2],
      [30, 2.4],
    ])
    .chasm(18.0, 1.4)
    .span([
      [30, 0],
      [28, -1.8],
    ])
    .chasm(19.5, 0.6)
    .span([
      [34, 1.2],
      [62, 0],
    ]);

  b.drone(28, 2.4)
    .barrier(36)
    .platform(46, 2.8, 12)
    .ribbon(63.0, 2.4, 22.0, 3.6, true)
    .gate(74, 0, 3.4)
    .golem(94, 2.2)
    // Chained double ribbon over twin marble sky-chasms
    .ribbon(105.5, 4.4, 23.0, 3.4, true)
    .arch(144, 9.0)
    .scarab(158, 3.0)
    .barrier(166)
    .platform(178, 3.0, 14)
    .shardArc(180, 190, 4.5, 4.5, 0.5, 5)
    .ribbon(190.5, 4.2, 21.0, 5.4, true)
    .gate(201, 0, 5.0)
    .arch(228, 8.8)
    .golem(250, 2.2)
    .ribbon(266.0, 3.8, 22.5, 4.4, true)
    .barrier(308)
    .platform(322, 2.9, 14)
    .boss(356, 'SKY ARCHON', 1.9);

  return b.build('sanctum-3', 'sanctum', 3, 'Sky Colonnade', 'Azure Sanctum · Stage III', 12.2);
}

function buildObservatory1(): StageDefinition {
  const b = new StageBuilder()
    .span([
      [36, 0],
      [30, -1.4],
      [30, 2.4],
      [28, 0],
    ])
    .chasm(8.0, 1.2)
    .span([
      [34, 0.4],
      [32, -2.0],
      [32, 2.6],
    ])
    .chasm(14.0, -0.8)
    .span([
      [36, -1.2],
      [34, 2.8],
      [28, 0],
    ])
    .chasm(8.2, 1.0)
    .span([
      [34, -0.6],
      [62, 0],
    ]);

  // Clean player-driven opening: Rune Monolith wall-kick straight into Astral Guardian Golem orb parry!
  b.shardArc(16, 26, 1.2, 1.2, 0.4, 4)
    .monolith(34, 4.8)
    .golem(54, 2.4)
    .platform(63, 4.4, 16)
    .shardArc(65, 77, 5.8, 5.8, 0.5, 5)
    .drone(74, 5.8)
    .scarab(92, 3.2)
    .updraft(106, 6.0, 14.5, -1.0)
    .gate(110, 0, 3.4)
    .shardArcAbs(105, 115, 2.6, 3.8, 2.2, 5)
    // Span 2: Monolith -> Light Gate aerial arc -> Golem
    .arch(137, 8.8)
    .monolith(161, 5.0)
    .gate(172, 0, 5.8)
    .platform(183, 4.2, 15)
    .shardArc(185, 196, 5.6, 5.6, 0.5, 5)
    .barrier(207)
    // Chasm 2 + Ribbon assist
    .ribbon(211.0, 4.6, 17.5, 3.8, true)
    // Span 3: Starlit ascent
    .golem(251, 2.2)
    .monolith(271, 5.0)
    .platform(281, 4.6, 16)
    .drone(289, 5.8)
    .shardArc(283, 295, 6.0, 6.0, 0.5, 5)
    .arch(307, 9.0)
    .gate(326, 0, 5.4)
    .shardArcAbs(321, 331, 4.8, 5.8, 2.2, 5)
    // Sanctum Boss Arena
    .barrier(354)
    .boss(384, 'ASTRAL SENTINEL', 1.9);

  return b.build('observatory-1', 'observatory', 1, 'First Star', 'Twilight Observatory · Stage I', 11.6);
}

function buildObservatory2(): StageDefinition {
  const b = new StageBuilder()
    .span([
      [34, 0],
      [28, -2.2],
      [28, 2.6],
    ])
    .chasm(17.0, 1.8)
    .span([
      [32, -1.0],
      [28, 2.4],
    ])
    .chasm(18.0, -0.6)
    .span([
      [34, -2.4],
      [32, 3.0],
    ])
    .chasm(17.5, 1.2)
    .span([
      [32, -1.0],
      [30, 2.2],
    ])
    .chasm(16.0, 0.6)
    .span([
      [32, 0.8],
      [62, 0],
    ]);

  b.monolith(40, 4.8)
    .platform(49, 4.5, 15)
    .shardArc(51, 62, 6.0, 6.0, 0.5, 5)
    .drone(58, 5.8)
    .ribbon(71.5, 2.6, 20.0, 4.2, true)
    .gate(82, 0, 4.0)
    .arch(108, 8.8)
    .monolith(128, 5.0)
    .gate(139, 0, 6.4)
    .ribbon(147.0, 5.0, 21.0, 4.2, true)
    .barrier(186)
    .platform(198, 3.0, 14)
    .golem(206, 2.2)
    .monolith(220, 5.2)
    .gate(232, 0, 7.2)
    .shardArcAbs(224, 242, 6.4, 6.6, 2.2, 6)
    .arch(266, 9.0)
    .scarab(278, 3.2)
    .barrier(290)
    .ribbon(309.0, 6.6, 19.0, 7.2, true)
    .monolith(340, 4.8)
    .boss(374, 'ECLIPSE WARDEN', 1.9);

  return b.build('observatory-2', 'observatory', 2, 'Aurora Crossing', 'Twilight Observatory · Stage II', 12.0);
}

function buildObservatory3(): StageDefinition {
  const b = new StageBuilder()
    .span([
      [34, 0],
      [30, -4.0],
      [28, 2.8],
    ])
    .chasm(18.0, 1.4)
    .span([
      [30, -1.6],
      [28, 2.6],
    ])
    .chasm(19.0, 0.8)
    .span([
      [34, -3.4],
      [30, 3.2],
    ])
    .chasm(19.5, 1.2)
    .span([
      [34, -1.4],
      [32, 2.8],
    ])
    .chasm(18.0, 1.0)
    .span([
      [38, 1.4],
      [66, 0],
    ]);

  // Grand culmination weaving every verb: Dive, Blade Dash, Parry, Arch, Ribbon, Monolith, Boss!
  b.barrier(42)
    .drone(52, 2.4)
    .arch(60, 8.8)
    .monolith(72, 5.0)
    .ribbon(73.5, 2.2, 21.0, 3.8, true)
    .gate(84, 0, 3.8)
    .golem(108, 2.2)
    .platform(120, 3.0, 14)
    .barrier(138)
    .ribbon(149.0, 3.6, 22.0, 4.4, true)
    .gate(160, 0, 4.6)
    .arch(188, 9.0)
    .monolith(210, 5.2)
    .platform(220, 4.6, 15)
    .shardArc(222, 233, 6.0, 6.0, 0.5, 5)
    .ribbon(233.5, 5.2, 22.5, 6.2, true)
    .gate(245, 0, 6.4)
    .barrier(274)
    .scarab(282, 3.0)
    .boulder(286, -6.6)
    .arch(292, 9.0)
    .monolith(314, 5.2)
    .ribbon(318.0, 8.0, 21.0, 9.0, true)
    .gate(329, 0, 9.2)
    .platform(356, 3.0, 15)
    .boss(388, 'HORIZON SOVEREIGN', 1.9);

  return b.build('observatory-3', 'observatory', 3, 'The Horizon Gate', 'Twilight Observatory · Stage III', 12.4);
}

export const ALL_STAGES: StageDefinition[] = [
  buildDunes1(),
  buildDunes2(),
  buildDunes3(),
  buildSanctum1(),
  buildSanctum2(),
  buildSanctum3(),
  buildObservatory1(),
  buildObservatory2(),
  buildObservatory3(),
];

export function getStageById(id: string): StageDefinition {
  return ALL_STAGES.find((s) => s.id === id) ?? ALL_STAGES[0];
}

export function getStagesForWorld(worldId: WorldId): StageDefinition[] {
  return ALL_STAGES.filter((s) => s.worldId === worldId);
}

export function getNextStage(currentId: string): StageDefinition | null {
  const idx = ALL_STAGES.findIndex((s) => s.id === currentId);
  if (idx < 0 || idx + 1 >= ALL_STAGES.length) return null;
  return ALL_STAGES[idx + 1];
}
