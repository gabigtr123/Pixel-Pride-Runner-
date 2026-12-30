import {
  BASE_SPEED,
  BIOMES,
  BOSS_PROJ_COOLDOWN,
  DISTANCE_PER_ZONE,
  GROUND_Y,
  MAX_FLOATING_TEXTS,
  MAX_PARTICLES,
  MAX_SPEED,
  OMEGA_BOSS_HP,
  VIRTUAL_WIDTH,
} from './constants';
import { hasRelic } from './relics';
import type { BossEntity, BossKind, GameState, HazardEntity, PlatformKind } from './types';

export function computeDifficulty(runTime: number, distance: number) {
  // Multi-knob progression: speed, spawn density, multi-archetype mix, elevated routes
  const speedRamp = Math.min(1, runTime / 115);
  const speed = BASE_SPEED + (MAX_SPEED - BASE_SPEED) * (1 - Math.pow(1 - speedRamp, 1.45));
  const minGapSec = Math.max(0.72, 1.55 - speedRamp * 0.78);
  const maxGapSec = Math.max(1.18, 2.3 - speedRamp * 0.98);
  const allowHopper = runTime >= 4.0;
  const allowSwooper = runTime >= 7.5;
  const allowFlame = runTime >= 11.5;
  const allowDoubleSpike = runTime >= 18.0;
  const zoneIndex = Math.floor(distance / DISTANCE_PER_ZONE) % BIOMES.length;

  return {
    speed,
    minGapSec,
    maxGapSec,
    allowHopper,
    allowSwooper,
    allowFlame,
    allowDoubleSpike,
    zoneIndex,
  };
}

interface BossDef {
  kind: BossKind;
  name: string;
  hp: number;
  baseY: number;
  width?: number;
  height?: number;
}

const BOSS_ROSTER: BossDef[] = [
  { kind: 'beetle', name: 'IRON BEETLE', hp: 3, baseY: GROUND_Y - 28, width: 36, height: 28 },
  { kind: 'golem', name: 'SAND GOLEM', hp: 4, baseY: GROUND_Y - 28, width: 36, height: 28 },
  { kind: 'drone', name: 'NEON DRONE', hp: 4, baseY: GROUND_Y - 54, width: 36, height: 28 },
  { kind: 'wyrm', name: 'CRYSTAL WYRM', hp: 5, baseY: GROUND_Y - 48, width: 36, height: 28 },
  { kind: 'drone', name: 'CYBER DRONE', hp: 5, baseY: GROUND_Y - 54, width: 36, height: 28 },
  { kind: 'kraken', name: 'ABYSS KRAKEN', hp: 5, baseY: GROUND_Y - 40, width: 40, height: 32 },
  { kind: 'automaton', name: 'CHRONO AUTOMATON', hp: 6, baseY: GROUND_Y - 34, width: 38, height: 32 },
  { kind: 'omega', name: 'OMEGA ECLIPSE', hp: OMEGA_BOSS_HP, baseY: GROUND_Y - 52, width: 44, height: 36 },
];

const KRAMPUS_BOSS_DEF: BossDef = {
  kind: 'krampus',
  name: 'FROST KRAMPUS',
  hp: 5,
  baseY: GROUND_Y - 34,
  width: 36,
  height: 28,
};

function findBossDefByKind(kind: BossKind): BossDef {
  if (kind === 'krampus') return KRAMPUS_BOSS_DEF;
  return BOSS_ROSTER.find((b) => b.kind === kind) ?? BOSS_ROSTER[0];
}

export function spawnBoss(
  state: GameState,
  pendingLevel: number,
  forcedKind?: BossKind,
): BossEntity {
  const spawnKrampus =
    !forcedKind &&
    state.christmasTheme &&
    (state.bossesDefeated === 0 || state.bossesDefeated % 2 === 0);
  const idx = (((pendingLevel - 2) % BOSS_ROSTER.length) + BOSS_ROSTER.length) % BOSS_ROSTER.length;
  const def = forcedKind
    ? findBossDefByKind(forcedKind)
    : spawnKrampus
      ? KRAMPUS_BOSS_DEF
      : BOSS_ROSTER[idx];
  const boss: BossEntity = {
    id: state.nextEntityId++,
    kind: def.kind,
    name: def.name,
    x: VIRTUAL_WIDTH + 38,
    y: def.baseY,
    targetX: 282,
    baseY: def.baseY,
    width: def.width ?? 36,
    height: def.height ?? 28,
    hp: def.hp,
    maxHp: def.hp,
    phaseTimer: 0,
    attackTimer: 1.9,
    hitFlash: 0,
    stompCooldown: 0,
    pendingLevel,
    enraged: false,
    projTimer: BOSS_PROJ_COOLDOWN,
  };
  state.boss = boss;
  state.omegaPhase = def.kind === 'omega' ? 1 : 0;
  state.audioQueue.push({ type: 'telegraph' });
  spawnFloatingText(
    state,
    VIRTUAL_WIDTH * 0.5,
    68,
    def.kind === 'omega' ? 'FINAL BOSS: OMEGA ECLIPSE!' : `BOSS: ${def.name}!`,
    def.kind === 'omega' ? '#FF88F4' : def.kind === 'krampus' ? '#78E8FF' : '#FF5874',
  );
  return boss;
}

export function spawnParticles(
  state: GameState,
  x: number,
  y: number,
  count: number,
  colors: string[],
  speedMin: number,
  speedMax: number,
  gravity: number,
  rng: () => number = Math.random,
  upwardBias = -40,
): void {
  for (let i = 0; i < count; i++) {
    const p = state.particles[state.particleCursor];
    state.particleCursor = (state.particleCursor + 1) % MAX_PARTICLES;
    const angle = rng() * Math.PI * 2;
    const mag = speedMin + rng() * (speedMax - speedMin);
    p.active = true;
    p.x = x + (rng() - 0.5) * 6;
    p.y = y + (rng() - 0.5) * 6;
    p.vx = Math.cos(angle) * mag;
    p.vy = Math.sin(angle) * mag + upwardBias;
    p.size = rng() > 0.55 ? 3 : 2;
    p.color = colors[Math.floor(rng() * colors.length) % colors.length];
    p.maxLife = 0.28 + rng() * 0.32;
    p.life = p.maxLife;
    p.gravity = gravity;
  }
}

export function spawnFloatingText(
  state: GameState,
  x: number,
  y: number,
  text: string,
  color: string,
): void {
  const ft = state.floatingTexts[state.textCursor];
  state.textCursor = (state.textCursor + 1) % MAX_FLOATING_TEXTS;
  ft.active = true;
  ft.x = x;
  ft.y = y;
  ft.vy = -34;
  ft.text = text;
  ft.color = color;
  ft.maxLife = 0.78;
  ft.life = ft.maxLife;
}

export function getFairSpawnX(state: GameState, minX: number, minGapPx = 76): number {
  let spawnX = minX;
  for (let i = 0; i < state.hazards.length; i++) {
    const h = state.hazards[i];
    if (h.stomped) continue;
    const rightEdge = h.x + h.width;
    if (rightEdge + minGapPx > spawnX) {
      spawnX = rightEdge + minGapPx;
    }
  }
  return spawnX;
}

export function getRightmostPlatformEnd(state: GameState): number {
  let maxEnd = -Infinity;
  for (let i = 0; i < state.platforms.length; i++) {
    const pl = state.platforms[i];
    if (pl.collapsed) continue;
    const end = pl.x + pl.width;
    if (end > maxEnd) maxEnd = end;
  }
  return maxEnd;
}

export function spawnHazardPattern(state: GameState, rng: () => number): void {
  const diff = computeDifficulty(state.runTime, state.distance);
  const spawnX = getFairSpawnX(state, VIRTUAL_WIDTH + 24, 78);

  // v8.1 Handcrafted Rhythmic Set-Piece Chunks (~34% of spawns after 6s) for engaging risk-reward flow!
  if (state.runTime >= 6.0 && !state.boss && rng() < 0.34) {
    const chunkRoll = rng();
    const platClear = getRightmostPlatformEnd(state) + 44 <= spawnX;

    if (chunkRoll < 0.28 && platClear) {
      // Chunk A — High-Low Risk/Reward Split: elevated coin deck above a guarded low spike lane
      const platW = 80;
      const platY = GROUND_Y - 46;
      state.platforms.push({
        id: state.nextEntityId++,
        x: spawnX,
        y: platY,
        width: platW,
        height: 10,
        kind: 'solid',
      });
      for (let i = 0; i < 4; i++) {
        state.pickups.push({
          id: state.nextEntityId++,
          kind: 'coin',
          x: spawnX + 10 + i * 16,
          y: platY - 16,
          width: 10,
          height: 10,
          bobOffset: i * 0.45,
          collected: false,
        });
      }
      state.hazards.push({
        id: state.nextEntityId++,
        kind: 'spike',
        x: spawnX + 34,
        y: GROUND_Y - 18,
        width: 14,
        height: 18,
        baseY: GROUND_Y - 18,
        vx: 0,
        vy: 0,
        phaseTimer: 0,
        telegraphTimer: 0,
        telegraphSounded: true,
        isActive: true,
        stomped: false,
        koTimer: 0,
        koVx: 0,
        koVy: 0,
        hitFlash: 0,
      });
      state.platformCooldown = Math.max(state.platformCooldown, 2.2);
      state.hazardCooldown = diff.minGapSec + 0.55 + rng() * (diff.maxGapSec - diff.minGapSec);
      return;
    }

    if (chunkRoll < 0.56 && diff.allowHopper) {
      // Chunk B — Stomp-Chain Hopper Duo: two staggered Hoppers bridged by a bounce coin arc
      for (let hIdx = 0; hIdx < 2; hIdx++) {
        const hx = spawnX + hIdx * 76;
        state.hazards.push({
          id: state.nextEntityId++,
          kind: 'hopper',
          x: hx,
          y: GROUND_Y - 16,
          width: 18,
          height: 16,
          baseY: GROUND_Y - 16,
          vx: -24,
          vy: 0,
          phaseTimer: 0.42 + hIdx * 0.35,
          telegraphTimer: 0,
          telegraphSounded: false,
          isActive: false,
          stomped: false,
          koTimer: 0,
          koVx: 0,
          koVy: 0,
          hitFlash: 0,
        });
      }
      for (let c = 0; c < 4; c++) {
        const t = c / 3;
        state.pickups.push({
          id: state.nextEntityId++,
          kind: 'coin',
          x: spawnX + 16 + c * 18,
          y: GROUND_Y - 40 - Math.sin(t * Math.PI) * 26,
          width: 10,
          height: 10,
          bobOffset: c * 0.5,
          collected: false,
        });
      }
      state.hazardCooldown = diff.minGapSec + 0.65 + rng() * (diff.maxGapSec - diff.minGapSec);
      return;
    }

    if (chunkRoll < 0.8 && state.runTime >= 9.0 && platClear) {
      // Chunk C — Spring-Vault Sky Arc: Spring Pad launching through Boost Ring + high coin rainbow
      const padY = GROUND_Y - 38;
      state.platforms.push({
        id: state.nextEntityId++,
        x: spawnX,
        y: padY,
        width: 52,
        height: 10,
        kind: 'spring',
      });
      state.pickups.push({
        id: state.nextEntityId++,
        kind: 'boostRing',
        x: spawnX + 38,
        y: Math.max(24, padY - 72),
        width: 22,
        height: 28,
        bobOffset: 0,
        collected: false,
      });
      for (let i = 0; i < 5; i++) {
        const t = i / 4;
        state.pickups.push({
          id: state.nextEntityId++,
          kind: 'coin',
          x: spawnX + 64 + i * 18,
          y: Math.max(24, padY - 56 - Math.sin(t * Math.PI) * 32),
          width: 10,
          height: 10,
          bobOffset: i * 0.5,
          collected: false,
        });
      }
      state.hazards.push({
        id: state.nextEntityId++,
        kind: 'spike',
        x: spawnX + 86,
        y: GROUND_Y - 18,
        width: 14,
        height: 18,
        baseY: GROUND_Y - 18,
        vx: 0,
        vy: 0,
        phaseTimer: 0,
        telegraphTimer: 0,
        telegraphSounded: true,
        isActive: true,
        stomped: false,
        koTimer: 0,
        koVx: 0,
        koVy: 0,
        hitFlash: 0,
      });
      state.platformCooldown = Math.max(state.platformCooldown, 2.8);
      state.hazardCooldown = diff.minGapSec + 0.72 + rng() * (diff.maxGapSec - diff.minGapSec);
      return;
    }

    if (diff.allowSwooper) {
      // Chunk D — Slide-Vault Weave: duckable high Swooper -> cleanly spaced Spike rewarding Slide-Jump Vault!
      const duckLaneY = GROUND_Y - 31;
      state.hazards.push({
        id: state.nextEntityId++,
        kind: 'swooper',
        x: spawnX + 26,
        y: duckLaneY,
        width: 20,
        height: 14,
        baseY: duckLaneY,
        vx: -50,
        vy: 0,
        phaseTimer: 0,
        telegraphTimer: 0.44,
        telegraphSounded: false,
        isActive: true,
        stomped: false,
        koTimer: 0,
        koVx: 0,
        koVy: 0,
        hitFlash: 0,
      });
      state.hazards.push({
        id: state.nextEntityId++,
        kind: 'spike',
        x: spawnX + 104,
        y: GROUND_Y - 18,
        width: 14,
        height: 18,
        baseY: GROUND_Y - 18,
        vx: 0,
        vy: 0,
        phaseTimer: 0,
        telegraphTimer: 0,
        telegraphSounded: true,
        isActive: true,
        stomped: false,
        koTimer: 0,
        koVx: 0,
        koVy: 0,
        hitFlash: 0,
      });
      // Guide coins rewarding the low slide -> high vault arc
      state.pickups.push({
        id: state.nextEntityId++,
        kind: 'coin',
        x: spawnX + 32,
        y: GROUND_Y - 14,
        width: 10,
        height: 10,
        bobOffset: 0,
        collected: false,
      });
      state.pickups.push({
        id: state.nextEntityId++,
        kind: 'coin',
        x: spawnX + 106,
        y: GROUND_Y - 54,
        width: 10,
        height: 10,
        bobOffset: 0.6,
        collected: false,
      });
      state.hazardCooldown = diff.minGapSec + 0.72 + rng() * (diff.maxGapSec - diff.minGapSec);
      return;
    }
  }

  const candidates: HazardEntity['kind'][] = ['spike'];
  if (diff.allowHopper) candidates.push('hopper', 'hopper');
  if (diff.allowSwooper) candidates.push('swooper', 'swooper');
  if (diff.allowFlame) candidates.push('flame');

  const chosen = candidates[Math.floor(rng() * candidates.length) % candidates.length];

  if (chosen === 'spike') {
    const isDouble = diff.allowDoubleSpike && rng() < 0.36;
    const width = isDouble ? 28 : 14;
    state.hazards.push({
      id: state.nextEntityId++,
      kind: 'spike',
      x: spawnX,
      y: GROUND_Y - 18,
      width,
      height: 18,
      baseY: GROUND_Y - 18,
      vx: 0,
      vy: 0,
      phaseTimer: 0,
      telegraphTimer: 0,
      telegraphSounded: true,
      isActive: true,
      stomped: false,
      koTimer: 0,
      koVx: 0,
      koVy: 0,
      hitFlash: 0,
    });
  } else if (chosen === 'hopper') {
    state.hazards.push({
      id: state.nextEntityId++,
      kind: 'hopper',
      x: spawnX,
      y: GROUND_Y - 16,
      width: 18,
      height: 16,
      baseY: GROUND_Y - 16,
      vx: -26,
      vy: 0,
      phaseTimer: 0.35 + rng() * 0.4,
      telegraphTimer: 0,
      telegraphSounded: false,
      isActive: false,
      stomped: false,
      koTimer: 0,
      koVx: 0,
      koVy: 0,
      hitFlash: 0,
    });
  } else if (chosen === 'swooper') {
    // High duckable altitude OR mid jumpable altitude
    const highDuckLane = rng() < 0.65;
    const baseY = highDuckLane ? GROUND_Y - 31 : GROUND_Y - 56;
    state.hazards.push({
      id: state.nextEntityId++,
      kind: 'swooper',
      x: Math.max(VIRTUAL_WIDTH + 54, spawnX + 24), // starts slightly off-screen while right-edge telegraph warns player
      y: baseY,
      width: 20,
      height: 14,
      baseY,
      vx: -54,
      vy: 0,
      phaseTimer: rng() * Math.PI * 2,
      telegraphTimer: 0.48,
      telegraphSounded: false,
      isActive: true,
      stomped: false,
      koTimer: 0,
      koVx: 0,
      koVy: 0,
      hitFlash: 0,
    });
  } else {
    // Telegraphed Flame Pillar: cycles idle -> telegraph -> flare
    state.hazards.push({
      id: state.nextEntityId++,
      kind: 'flame',
      x: spawnX,
      y: GROUND_Y - 14,
      width: 16,
      height: 14,
      baseY: GROUND_Y - 14,
      vx: 0,
      vy: 0,
      phaseTimer: 0.5 + rng() * 0.35,
      telegraphTimer: 0,
      telegraphSounded: false,
      isActive: false,
      stomped: false,
      koTimer: 0,
      koVx: 0,
      koVy: 0,
      hitFlash: 0,
    });
  }

  state.hazardCooldown = diff.minGapSec + rng() * (diff.maxGapSec - diff.minGapSec);
}

export function spawnPlatformAndCoins(state: GameState, rng: () => number): void {
  const allowMoving = state.level >= 4 || state.zoneIndex >= 3 || (state.odysseyStage ?? 0) >= 4;
  const allowZipRail = state.level >= 7 || state.zoneIndex >= 8 || (state.odysseyStage ?? 0) >= 7;
  let kind: PlatformKind = 'solid';
  if (allowZipRail && rng() < 0.32) {
    kind = 'zipRail';
  } else if (allowMoving && rng() < 0.3) {
    kind = 'moving';
  } else if (state.runTime >= 10) {
    const roll = rng();
    if (roll < 0.25) kind = 'spring';
    else if (roll < 0.5) kind = 'crumbling';
  }

  const width =
    kind === 'spring'
      ? 56
      : kind === 'zipRail'
        ? 112 + Math.floor(rng() * 3) * 16
        : 64 + Math.floor(rng() * 3) * 16; // 64, 80, or 96
  const y =
    kind === 'spring'
      ? GROUND_Y - 44
      : kind === 'zipRail'
        ? rng() < 0.5
          ? GROUND_Y - 46
          : GROUND_Y - 64
        : rng() < 0.55
          ? GROUND_Y - 46
          : GROUND_Y - 72;
  const x = Math.max(VIRTUAL_WIDTH + 24, getRightmostPlatformEnd(state) + 48);

  if (kind === 'moving') {
    const patrolAxis: 'x' | 'y' = rng() < 0.5 ? 'x' : 'y';
    state.platforms.push({
      id: state.nextEntityId++,
      x,
      y,
      width,
      height: 10,
      kind,
      originX: x,
      originY: y,
      patrolAxis,
      patrolAmp: patrolAxis === 'x' ? 24 : 18,
      patrolSpeed: 2.2 + rng() * 0.8,
      patrolPhase: 0,
    });
  } else {
    state.platforms.push({
      id: state.nextEntityId++,
      x,
      y,
      width,
      height: kind === 'zipRail' ? 6 : 10,
      kind,
    });
  }

  const lucky = hasRelic(state, 'luckyClover');

  if (kind === 'spring') {
    // High-altitude bonus coin arc rewarding a Spring Pad launch
    const arcCount = 5;
    for (let i = 0; i < arcCount; i++) {
      const t = i / (arcCount - 1);
      const cx = x + width * 0.5 + 18 + i * 18;
      const cy = y - 62 - Math.sin(t * Math.PI) * 34;
      const isGift = i === 2 && (state.christmasTheme || (lucky && rng() < 0.36));
      state.pickups.push({
        id: state.nextEntityId++,
        kind: isGift ? 'gift' : 'coin',
        x: cx,
        y: Math.max(24, cy),
        width: isGift ? 12 : 10,
        height: isGift ? 12 : 10,
        bobOffset: i * 0.5,
        collected: false,
      });
    }
  } else {
    // Place a neat row of 3-7 coins atop the platform/rail (center becomes a Gift Box in Christmas theme)
    const maxCoins = kind === 'zipRail' ? 7 : 5;
    const coinCount = Math.min(maxCoins, Math.floor((width - 12) / 16));
    const startX = x + (width - coinCount * 16) * 0.5 + 3;
    const centerIdx = Math.floor(coinCount / 2);
    for (let i = 0; i < coinCount; i++) {
      const isGift = i === centerIdx && (state.christmasTheme || (lucky && rng() < 0.36));
      state.pickups.push({
        id: state.nextEntityId++,
        kind: isGift ? 'gift' : 'coin',
        x: startX + i * 16,
        y: isGift ? y - 18 : y - 16,
        width: isGift ? 12 : 10,
        height: isGift ? 12 : 10,
        bobOffset: i * 0.45,
        collected: false,
      });
    }
  }

  state.platformCooldown = 4.2 + rng() * 2.8;
}

export function spawnCoinArc(state: GameState, rng: () => number): void {
  const count = 4 + Math.floor(rng() * 3); // 4-6 coins
  const startX = VIRTUAL_WIDTH + 20;
  const isArc = rng() < 0.6;
  const baseY = isArc ? GROUND_Y - 26 : GROUND_Y - 18;
  const lucky = hasRelic(state, 'luckyClover');
  const giftChance = state.christmasTheme ? Math.min(0.95, 0.45 * (lucky ? 1.8 : 1)) : lucky ? 0.22 : 0;
  const spawnRing = isArc && state.runTime >= 4.0 && !state.boss && rng() < 0.26;
  if (spawnRing) {
    state.pickups.push({
      id: state.nextEntityId++,
      kind: 'boostRing',
      x: startX - 10,
      y: Math.max(30, baseY - 38),
      width: 22,
      height: 28,
      bobOffset: 0,
      collected: false,
    });
  }
  const coinStartX = spawnRing ? startX + 20 : startX;
  for (let i = 0; i < count; i++) {
    const t = count > 1 ? i / (count - 1) : 0.5;
    const arcLift = isArc ? Math.sin(t * Math.PI) * 34 : 0;
    const isGift = giftChance > 0 && i === Math.floor(count / 2) && rng() < giftChance;
    state.pickups.push({
      id: state.nextEntityId++,
      kind: isGift ? 'gift' : 'coin',
      x: coinStartX + i * 16,
      y: baseY - arcLift - (isGift ? 2 : 0),
      width: isGift ? 12 : 10,
      height: isGift ? 12 : 10,
      bobOffset: i * 0.5,
      collected: false,
    });
  }
  state.coinArcCooldown = 2.6 + rng() * 2.0;
}

export function spawnPowerup(state: GameState, rng: () => number): void {
  const p = state.player;
  const roll = rng();
  let kind: 'shield' | 'heart' | 'magnet' | 'doubleScore' | 'slowMo' | 'turboDash' = 'shield';
  if (p.hp < p.maxHp && roll < 0.28) {
    kind = 'heart';
  } else if (roll < 0.44 && !p.shieldActive) {
    kind = 'shield';
  } else if (roll < 0.6) {
    kind = 'magnet';
  } else if (roll < 0.74) {
    kind = 'doubleScore';
  } else if (roll < 0.87) {
    kind = 'slowMo';
  } else {
    kind = 'turboDash';
  }

  state.pickups.push({
    id: state.nextEntityId++,
    kind,
    x: VIRTUAL_WIDTH + 24,
    y: GROUND_Y - 54 - Math.floor(rng() * 24),
    width: 14,
    height: 14,
    bobOffset: 0,
    collected: false,
  });

  const baseCooldown = Math.max(6.5, 13.5 - state.powerupCooldownReduction);
  const rawCooldown = baseCooldown + rng() * 6.5;
  state.powerupCooldown = hasRelic(state, 'luckyClover') ? rawCooldown / 1.8 : rawCooldown;
}
