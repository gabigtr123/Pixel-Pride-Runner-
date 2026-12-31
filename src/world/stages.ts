import type {
  LightShard,
  ScenicLandmark,
  StageDefinition,
  TerrainKnot,
  TerrainSpan,
  WorldId,
  WorldStructure,
} from '../core/types.ts';
import { createTerrainSpan, sampleRibbonY, sampleTerrain } from './terrain.ts';

/**
 * Handcrafted Stage Authoring DSL:
 * Lets every stage read like a musical score of elevation curves, chasms,
 * arches, viaducts, ribbon rails, monoliths, crystal barriers, and shard arcs.
 */
class StageBuilder {
  private idCounter = 1;
  private spans: TerrainSpan[] = [];
  private structures: WorldStructure[] = [];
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
      shards: this.shards,
      landmarks: this.landmarks,
    };
  }
}

function buildDunes1(): StageDefinition {
  const b = new StageBuilder()
    // Opening sweeping dawn dunes
    .span([
      [42, 0],
      [26, -3.2],
      [22, 1.4],
      [28, -2.2],
      [34, 0],
    ])
    .chasm(9.5, -0.8)
    .span([
      [26, -1.6],
      [28, 2.0],
      [30, -3.4],
      [34, 0],
    ])
    .chasm(10.5, 0.4)
    .span([
      [36, -1.8],
      [34, 0.8],
      [32, -2.8],
      [44, 0],
    ])
    .chasm(11.0, -0.6)
    .span([
      [38, -1.2],
      [34, 1.4],
      [58, 0],
    ]);

  // Rhythmic placements teaching Jump, Lotus Vault, Harmonic Rings, Slide, Rolling Boulders & Light Dash
  b.shardArc(18, 28, 1.1, 1.1, 0.5, 4)
    .bounce(30)
    .ringChain(38, 4.6, 3, 7.2, 2.0)
    .arch(74, 8.5)
    .shardArc(75, 81.5, 0.55, 0.55, 0, 4)
    .boulder(102, -5.2)
    .hazard(116, 1.8)
    .shardArc(100, 114, 1.2, 1.2, 2.4, 5)
    // First chasm leap + Light Gate welcome
    .gate(138.5, 0, -2.2)
    .shardArcAbs(134, 146, -2.4, -2.2, 2.4, 5)
    // Second span: downhill dive + crystal barrier + lotus launch + boulder
    .barrier(164)
    .bounce(174)
    .platform(182, 2.9, 14)
    .shardArcAbs(184, 194, b.groundY(189) + 4.4, b.groundY(189) + 4.4, 0.5, 5)
    .hazard(188, 2.0)
    .arch(216, 9.0)
    .shardArc(217, 224, 3.3, 3.3, 0.5, 4)
    .boulder(244, -5.6)
    // Second chasm with Light Gate
    .gate(266.5, 0, -5.2)
    .shardArcAbs(261, 274, -5.6, -5.0, 2.3, 5)
    // Third span: sweeping downhill + rings + boulder + dual arches
    .barrier(304)
    .bounce(318)
    .ringChain(326, b.groundY(332) + 4.2, 3, 7.5, 1.8)
    .shardArc(332, 356, 1.0, 1.0, 0.5, 5)
    .arch(366, 8.5)
    .boulder(392, -5.4)
    // Final chasm + Sanctum ascent
    .gate(424.5, 0, -7.8)
    .shardArcAbs(419, 432, -8.4, -7.8, 2.4, 5)
    .platform(450, 2.8, 13)
    .shardArc(452, 461, 4.3, 4.3, 0.4, 4);

  return b.build('dunes-1', 'dunes', 1, 'First Light', 'Sunlit Dunes · Stage I', 14.5);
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
    .chasm(11.5, -1.0)
    .span([
      [32, -3.6],
      [28, 1.6],
      [34, -3.8],
      [26, 0],
    ])
    .chasm(12.0, 0.6)
    .span([
      [30, -2.2],
      [34, -4.0],
      [32, 2.2],
      [30, 0],
    ])
    .chasm(12.5, -1.2)
    .span([
      [36, -2.6],
      [30, 1.8],
      [62, 0],
    ]);

  b.shardArc(24, 52, 1.0, 1.0, 0.4, 6)
    .barrier(62)
    .arch(82, 9.0)
    .shardArc(83, 90, 0.55, 0.55, 0, 4)
    .boulder(110, -5.8)
    .bridge(131.5, 9.5, -8.8)
    .gate(135.5, 0, -6.2)
    .shardArcAbs(130, 143, -6.8, -6.4, 2.6, 5)
    // Long downhill momentum dive stretch + Updraft lift to high viaduct
    .barrier(164)
    .updraft(171, 5.5, 13.5)
    .platform(180, 3.0, 15)
    .hazard(186, 2.2)
    .shardArc(182, 193, 4.4, 4.4, 0.6, 5)
    .arch(216, 9.5)
    .boulder(236, -5.6)
    .barrier(248)
    // Chasm 2
    .gate(267.5, 0, -13.0)
    .shardArcAbs(262, 275, -13.8, -12.6, 2.5, 5)
    // Span 3: fast desert descent with Lotus Vault + Ring Chain
    .bounce(292)
    .ringChain(300, b.groundY(306) + 4.4, 3, 7.2, 1.8)
    .arch(320, 8.8)
    .barrier(344)
    .platform(358, 2.9, 14)
    .boulder(378, -5.8)
    .shardArc(360, 370, 4.4, 4.4, 0.5, 5)
    // Final chasm & sprint to Sanctum
    .gate(405.5, 0, -17.6)
    .barrier(446)
    .arch(468, 8.5)
    .shardArc(486, 504, 1.2, 1.2, 1.4, 5);

  return b.build('dunes-2', 'dunes', 2, 'Amber Descent', 'Sunlit Dunes · Stage II', 15.6);
}

function buildDunes3(): StageDefinition {
  const b = new StageBuilder()
    .span([
      [32, 0],
      [28, -3.6],
      [28, 2.0],
      [30, -3.2],
    ])
    .chasm(12.5, 0.5)
    .span([
      [24, -1.6],
      [26, 2.4],
    ])
    .chasm(13.0, -1.4)
    .span([
      [34, -4.0],
      [32, 1.8],
      [32, -2.4],
    ])
    .chasm(13.0, 0.8)
    .span([
      [32, -2.0],
      [30, 2.6],
      [34, -3.0],
    ])
    .chasm(12.5, -0.6)
    .span([
      [34, 1.4],
      [64, 0],
    ]);

  b.bounce(28)
    .ringChain(36, 3.6, 2, 7.0, 1.6)
    .barrier(52)
    .arch(68, 9.0)
    .boulder(92, -6.0)
    .gate(106, 0, -2.6)
    .shardArcAbs(100, 113, -3.4, -2.2, 2.5, 5)
    // Sky-bridge island
    .platform(124, 2.9, 13)
    .shardArc(126, 135, 4.4, 4.4, 0.4, 4)
    .hazard(130, 2.0)
    .bridge(163.5, 10.5, -4.4)
    .gate(169, 0, -1.8)
    .shardArcAbs(163, 176, -2.4, -2.6, 2.5, 5)
    // Sweeping dune valley + Updraft lift over twin arches
    .barrier(196)
    .updraft(204, 5.5, 13.5)
    .arch(216, 9.0)
    .arch(234, 9.0)
    .shardArc(218, 241, 3.4, 3.4, 0.5, 6)
    .boulder(260, -6.0)
    .gate(280, 0, -7.8)
    .shardArcAbs(274, 287, -8.4, -7.0, 2.5, 5)
    // Fourth span
    .platform(304, 2.9, 15)
    .barrier(328)
    .boulder(346, -6.2)
    .arch(362, 8.5)
    .gate(390, 0, -9.8)
    .shardArcAbs(384, 397, -10.4, -9.8, 2.6, 5)
    // Sanctum finale
    .barrier(422)
    .shardArc(442, 464, 1.2, 1.2, 1.8, 5);

  return b.build('dunes-3', 'dunes', 3, 'Solar Spire', 'Sunlit Dunes · Stage III', 16.5);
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

  // Introduces Luminous Ribbon Rails, Lotus Vaults & Updraft Glides spanning wide marble chasms!
  b.shardArc(20, 32, 1.2, 1.2, 0.7, 4)
    .bounce(34)
    .ringChain(41, 4.2, 2, 7.0, 1.4)
    .platform(52, 2.8, 14)
    .shardArc(54, 64, 4.3, 4.3, 0.4, 4)
    .updraft(64, 5.2, 13.5)
    // Ribbon 1 across first marble chasm
    .ribbon(69.5, 2.2, 19.0, 2.4, true)
    // Span 2: Marble arches & viaduct
    .arch(106, 8.8)
    .boulder(128, -5.6)
    .platform(142, 2.9, 14)
    .shardArc(144, 154, 4.4, 4.4, 0.4, 4)
    // Ribbon 2 across grand chasm + mid-air Light Gate
    .ribbon(176.5, 3.4, 21.0, 2.4, true)
    .gate(187, 0, 3.6)
    // Span 3: dual-route viaduct
    .barrier(218)
    .arch(236, 9.0)
    .bounce(254)
    .platform(262, 3.0, 15)
    .hazard(269, 2.0)
    // Ribbon 3 soaring into final terrace
    .ribbon(291.5, 2.8, 20.5, 3.5, true)
    .barrier(332)
    .boulder(348, -5.6)
    .arch(354, 9.0)
    .shardArc(376, 396, 1.3, 1.3, 1.6, 5);

  return b.build('sanctum-1', 'sanctum', 1, 'Cloud Viaduct', 'Azure Sanctum · Stage I', 15.2);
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
    .barrier(58)
    .ribbon(71.0, 2.2, 21.0, 3.2, true)
    .platform(102, 2.9, 14)
    .boulder(116, -5.8)
    .gate(132, 0, 2.6)
    .bridge(146.0, 10.5, -0.6)
    .ribbon(143.0, 1.8, 22.0, 1.2, true)
    // Courtyard terraces
    .arch(184, 9.0)
    .updraft(196, 5.5, 13.5)
    .platform(206, 3.0, 16)
    .barrier(214)
    .shardArc(208, 220, 4.5, 4.5, 0.5, 5)
    .boulder(236, -6.0)
    // Elevated Ribbon ascent
    .ribbon(253.5, 3.6, 21.5, 4.8, true)
    .gate(264, 0, 4.6)
    .arch(294, 8.8)
    .barrier(318)
    // Final aerial ribbon into Sanctum
    .ribbon(334.0, 4.2, 19.0, 3.2, true)
    .platform(366, 2.8, 12)
    .shardArc(384, 404, 1.2, 1.2, 1.6, 5);

  return b.build('sanctum-2', 'sanctum', 2, 'Hanging Gardens', 'Azure Sanctum · Stage II', 16.0);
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

  b.barrier(36)
    .platform(46, 2.8, 12)
    .ribbon(63.0, 2.4, 22.0, 3.6, true)
    .gate(74, 0, 3.4)
    .boulder(94, -6.2)
    // Chained double ribbon over twin marble sky-chasms
    .ribbon(105.5, 4.4, 23.0, 3.4, true)
    .arch(144, 9.0)
    .barrier(166)
    .platform(178, 3.0, 14)
    .shardArc(180, 190, 4.5, 4.5, 0.5, 5)
    .ribbon(190.5, 4.2, 21.0, 5.4, true)
    .gate(201, 0, 5.0)
    .arch(228, 8.8)
    .boulder(250, -6.4)
    .ribbon(266.0, 3.8, 22.5, 4.4, true)
    .barrier(308)
    .platform(322, 2.9, 14)
    .shardArc(344, 366, 1.4, 1.4, 1.8, 5);

  return b.build('sanctum-3', 'sanctum', 3, 'Sky Colonnade', 'Azure Sanctum · Stage III', 16.8);
}

function buildObservatory1(): StageDefinition {
  const b = new StageBuilder()
    .span([
      [36, 0],
      [30, -1.4],
      [30, 2.4],
      [28, 0],
    ])
    .chasm(13.0, 1.6)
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
    .chasm(14.0, 1.4)
    .span([
      [34, -0.6],
      [62, 0],
    ]);

  // Introduces Wall-Kick Monolith Obelisks, Lotus Vaults & Harmonic Rings under the aurora!
  b.shardArc(18, 28, 1.2, 1.2, 0.6, 4)
    .bounce(30)
    .ringChain(37, 4.2, 2, 6.8, 1.5)
    .monolith(54, 4.8)
    .platform(63, 4.4, 16)
    .shardArc(65, 77, 5.8, 5.8, 0.5, 5)
    .hazard(70, 2.0)
    .boulder(92, -5.8)
    .updraft(108, 6.0, 14.5, -1.0)
    .gate(112, 0, 3.6)
    .shardArcAbs(106, 120, 2.6, 4.2, 2.4, 5)
    // Span 2: Monolith -> Light Gate aerial arc
    .arch(142, 8.8)
    .monolith(166, 5.0)
    .gate(177, 0, 5.8)
    .platform(188, 4.2, 15)
    .shardArc(190, 201, 5.6, 5.6, 0.5, 5)
    .barrier(212)
    // Chasm 2 + Ribbon assist
    .ribbon(216.0, 4.6, 17.5, 3.8, true)
    // Span 3: Starlit ascent
    .boulder(256, -6.0)
    .monolith(276, 5.0)
    .platform(286, 4.6, 16)
    .shardArc(288, 300, 6.0, 6.0, 0.5, 5)
    .arch(312, 9.0)
    .gate(334, 0, 5.8)
    .shardArcAbs(328, 342, 5.0, 6.2, 2.4, 5)
    // Sanctum finale
    .barrier(364)
    .shardArc(384, 404, 1.3, 1.3, 1.6, 5);

  return b.build('observatory-1', 'observatory', 1, 'First Star', 'Twilight Observatory · Stage I', 15.8);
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
    .ribbon(71.5, 2.6, 20.0, 4.2, true)
    .gate(82, 0, 4.0)
    .arch(108, 8.8)
    .monolith(128, 5.0)
    .gate(139, 0, 6.4)
    .ribbon(147.0, 5.0, 21.0, 4.2, true)
    .barrier(186)
    .platform(198, 3.0, 14)
    .boulder(204, -6.2)
    .monolith(220, 5.2)
    .gate(232, 0, 7.2)
    .shardArcAbs(224, 242, 6.4, 6.6, 2.2, 6)
    .arch(266, 9.0)
    .barrier(290)
    .ribbon(309.0, 6.6, 19.0, 7.2, true)
    .monolith(340, 4.8)
    .shardArc(350, 374, 4.8, 1.6, 2.2, 6);

  return b.build('observatory-2', 'observatory', 2, 'Aurora Crossing', 'Twilight Observatory · Stage II', 16.6);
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

  // Grand culmination weaving every verb: Dive, Dash, Arch, Ribbon, Monolith, Rolling Boulder, Light Gate!
  b.barrier(42)
    .arch(60, 8.8)
    .monolith(72, 5.0)
    .ribbon(73.5, 2.2, 21.0, 3.8, true)
    .gate(84, 0, 3.8)
    .boulder(108, -6.5)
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
    .boulder(286, -6.6)
    .arch(292, 9.0)
    .monolith(314, 5.2)
    .ribbon(318.0, 8.0, 21.0, 9.0, true)
    .gate(329, 0, 9.2)
    .platform(356, 3.0, 15)
    .shardArc(376, 404, 1.5, 1.5, 2.2, 6);

  return b.build('observatory-3', 'observatory', 3, 'The Horizon Gate', 'Twilight Observatory · Stage III', 17.4);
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
