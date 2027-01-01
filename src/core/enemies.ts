import type { EnergyOrb, RunState, SlashArc } from './types.ts';
import type { WorldPalette } from '../world/palettes.ts';
import { sampleTerrain } from '../world/terrain.ts';

export const ORB_POOL_SIZE = 16;
export const SLASH_POOL_SIZE = 10;

export function createOrbPool(): EnergyOrb[] {
  const pool: EnergyOrb[] = [];
  for (let i = 0; i < ORB_POOL_SIZE; i++) {
    pool.push({
      active: false,
      id: 0,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      radius: 0.42,
      parried: false,
      ownerEnemyId: -1,
      life: 0,
      maxLife: 2.5,
      color: '#FF4D6D',
    });
  }
  return pool;
}

export function createSlashPool(): SlashArc[] {
  const pool: SlashArc[] = [];
  for (let i = 0; i < SLASH_POOL_SIZE; i++) {
    pool.push({
      active: false,
      x: 0,
      y: 0,
      angle: 0,
      radius: 2.0,
      life: 0,
      maxLife: 0.24,
      kind: 'slash',
      color: '#FFF0A8',
    });
  }
  return pool;
}

export function spawnSlashArc(
  state: RunState,
  x: number,
  y: number,
  angle: number,
  radius: number,
  kind: SlashArc['kind'],
  color: string
): void {
  const s = state.slashes[state.slashCursor];
  state.slashCursor = (state.slashCursor + 1) % state.slashes.length;
  s.active = true;
  s.x = x;
  s.y = y;
  s.angle = angle;
  s.radius = radius;
  s.kind = kind;
  s.color = color;
  s.maxLife = kind === 'parry' ? 0.34 : kind === 'slam' ? 0.30 : 0.22;
  s.life = s.maxLife;
}

export function spawnEnergyOrb(
  state: RunState,
  x: number,
  y: number,
  vx: number,
  vy: number,
  ownerEnemyId: number,
  color: string
): void {
  const orb = state.orbs[state.orbCursor];
  state.orbCursor = (state.orbCursor + 1) % state.orbs.length;
  orb.active = true;
  orb.id = state.endlessNextId++;
  orb.x = x;
  orb.y = y;
  orb.vx = vx;
  orb.vy = vy;
  orb.radius = 0.42;
  orb.parried = false;
  orb.ownerEnemyId = ownerEnemyId;
  orb.life = 3.4;
  orb.maxLife = 3.4;
  orb.color = color;
}

export interface EnemyCallbacks {
  spawnParticle: (
    state: RunState,
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    maxLife: number,
    color: string,
    kind: RunState['particles'][number]['kind']
  ) => void;
  registerTrick: (state: RunState, label: string, flowGain: number, basePts: number) => void;
  onDamage: (state: RunState) => boolean;
}

function killEnemy(
  state: RunState,
  e: RunState['enemies'][number],
  palette: WorldPalette,
  cb: EnemyCallbacks,
  label: string,
  pts: number,
  slashKind: SlashArc['kind'],
  bounceHero: boolean
): void {
  const r = state.runner;
  e.alive = false;
  e.hitAnim = 0.01;
  state.kills++;
  state.hitstopTimer = Math.max(state.hitstopTimer, 0.048);
  state.camera.shake = Math.max(state.camera.shake, 0.34);
  state.camera.warp = Math.max(state.camera.warp, 0.52);
  state.lightPulse = Math.max(state.lightPulse, 0.45);
  state.events.push({ type: 'enemyKill' });

  // Combat resets dash & double-jump for fluid aerial chains!
  r.dashCooldown = 0;
  r.jumpsUsed = Math.min(r.jumpsUsed, 1);
  if (bounceHero && !r.grounded) {
    r.vy = Math.max(r.vy, 11.4);
  }
  if (state.kills % 3 === 0 && r.shieldPips < 3) {
    r.shieldPips = Math.min(3, r.shieldPips + 1);
    r.hasShield = r.shieldPips > 0;
  }

  const cx = e.x;
  const cy = e.y + e.height * 0.5;
  const slashAng = slashKind === 'slam' ? 0 : r.facing > 0 ? -0.35 : Math.PI + 0.35;
  spawnSlashArc(state, cx, cy, slashAng, slashKind === 'slam' ? 2.6 : 2.15, slashKind, palette.accentGlow);
  cb.registerTrick(state, label, 0.22, pts);

  cb.spawnParticle(state, cx, cy, 0, 0, 0.72, 0.42, palette.accentGlow, 'ring');
  for (let k = 0; k < 22; k++) {
    const a = (k / 22) * Math.PI * 2 + (Math.random() - 0.5) * 0.2;
    const spd = 4.0 + Math.random() * 8.5;
    cb.spawnParticle(
      state,
      cx,
      cy,
      Math.cos(a) * spd + r.vx * 0.18,
      Math.sin(a) * spd + 1.5,
      k % 2 === 0 ? 0.20 : 0.16,
      0.50 + Math.random() * 0.22,
      k % 3 === 0 ? palette.hazardGlow : palette.accentGlow,
      k % 2 === 0 ? 'shard' : 'spark'
    );
  }
}

export function shatterNearbyGroundEnemies(
  state: RunState,
  x: number,
  radius: number,
  palette: WorldPalette,
  cb: EnemyCallbacks
): void {
  for (let i = 0; i < state.enemies.length; i++) {
    const e = state.enemies[i];
    if (!e.alive) continue;
    if (Math.abs(e.x - x) <= radius && Math.abs(e.y - state.runner.y) <= 2.4) {
      killEnemy(state, e, palette, cb, e.kind === 'scarab' ? 'SCARAB CRUSH' : 'SLAM KILL', 320, 'slam', false);
    }
  }
}

export function updateEnemiesAndOrbs(
  state: RunState,
  dt: number,
  palette: WorldPalette,
  cb: EnemyCallbacks
): boolean {
  for (let i = 0; i < state.slashes.length; i++) {
    const sl = state.slashes[i];
    if (!sl.active) continue;
    sl.life -= dt;
    if (sl.life <= 0) sl.active = false;
  }

  const r = state.runner;
  const facing = r.facing || 1;
  const heroSlashing = r.slashTimer > 0 || r.dashing || state.overdrive;

  // 1. Update Enemies (bidirectional tracking!)
  for (let i = 0; i < state.enemies.length; i++) {
    const e = state.enemies[i];
    if (!e.alive) {
      if (e.hitAnim > 0) e.hitAnim += dt;
      continue;
    }

    if (e.kind === 'drone') {
      e.y = e.baseY + Math.sin(state.time * 3.0 + e.phase) * 0.45;
      const dist = Math.abs(e.x - r.x);
      e.telegraphTimer = dist < 14 ? Math.max(0, 1 - dist / 14) : 0;
    } else if (e.kind === 'scarab') {
      e.x += e.vx * dt;
      if (e.x > e.baseX + e.patrolRange) {
        e.x = e.baseX + e.patrolRange;
        e.vx = -Math.abs(e.vx || 3.4);
      } else if (e.x < e.baseX - e.patrolRange) {
        e.x = e.baseX - e.patrolRange;
        e.vx = Math.abs(e.vx || 3.4);
      }
      const g = sampleTerrain(state.spans, e.x);
      if (g.solid) e.y = g.y;
    } else if (e.kind === 'golem') {
      e.y = e.baseY + Math.sin(state.time * 2.2 + e.phase) * 0.34;
      const dist = Math.abs(e.x - r.x);
      if (!state.isTitleDemo && dist > 4.5 && dist < 26.0) {
        e.fireCooldown -= dt;
        e.telegraphTimer = e.fireCooldown <= 0.55 ? 1 - Math.max(0, e.fireCooldown) / 0.55 : 0;
        if (e.fireCooldown <= 0) {
          e.fireCooldown = 2.4;
          e.telegraphTimer = 0;
          state.events.push({ type: 'orbFire' });
          const dirToHero = r.x >= e.x ? 1 : -1;
          spawnEnergyOrb(state, e.x + dirToHero * 1.15, e.y + 1.15, dirToHero * 11.5, 0, e.id, palette.hazardGlow);
        }
      } else {
        e.telegraphTimer = 0;
      }
    }
  }

  // Bidirectional slash reach in front of hero
  const slashMinX = facing > 0 ? r.x - 0.75 : r.x - 3.45;
  const slashMaxX = facing > 0 ? r.x + 3.45 : r.x + 0.75;

  // 2. Update Energy Orbs (Bidirectional Parry & Deflect Kill!)
  for (let i = 0; i < state.orbs.length; i++) {
    const orb = state.orbs[i];
    if (!orb.active) continue;
    orb.life -= dt;
    if (orb.life <= 0) {
      orb.active = false;
      continue;
    }
    orb.x += orb.vx * dt;
    orb.y += orb.vy * dt;

    if (state.isTitleDemo) continue;

    if (orb.parried) {
      for (let j = 0; j < state.enemies.length; j++) {
        const e = state.enemies[j];
        if (!e.alive) continue;
        const dx = orb.x - e.x;
        const dy = orb.y - (e.y + e.height * 0.5);
        if (dx * dx + dy * dy <= 2.2 * 2.2) {
          orb.active = false;
          killEnemy(state, e, palette, cb, 'DEFLECT KILL', 500, 'parry', false);
          break;
        }
      }
      continue;
    }

    // Incoming enemy orb vs. Hero Parry Window (left OR right!)
    if (
      heroSlashing &&
      orb.x >= slashMinX &&
      orb.x <= slashMaxX &&
      Math.abs(orb.y - (r.y + 1.0)) <= 1.8
    ) {
      orb.parried = true;
      // Reflect straight back toward shooter or in facing direction
      const deflectDir = orb.vx !== 0 ? -Math.sign(orb.vx) : facing;
      orb.vx = deflectDir * 36.0;
      orb.vy = 0;
      orb.life = 2.0;
      orb.maxLife = 2.0;
      orb.color = palette.accentGlow;
      state.hitstopTimer = 0.055;
      state.camera.shake = Math.max(state.camera.shake, 0.36);
      state.camera.warp = Math.max(state.camera.warp, 0.72);
      state.lightPulse = 0.65;
      state.parries++;
      r.attackKind = 'parry';
      r.dashCooldown = 0;
      r.jumpsUsed = Math.min(r.jumpsUsed, 1);
      r.shieldPips = Math.min(3, r.shieldPips + 1);
      r.hasShield = r.shieldPips > 0;
      spawnSlashArc(state, orb.x, orb.y, 0, 2.45, 'parry', palette.accentGlow);
      cb.registerTrick(state, 'PARRY!', 0.26, 400);
      state.events.push({ type: 'parry' });
      cb.spawnParticle(state, orb.x, orb.y, 0, 0, 0.9, 0.45, palette.accentGlow, 'ring');
      for (let k = 0; k < 20; k++) {
        const a = (k / 20) * Math.PI * 2;
        cb.spawnParticle(
          state,
          orb.x,
          orb.y,
          Math.cos(a) * 8.0,
          Math.sin(a) * 8.0,
          0.18,
          0.46,
          k % 2 === 0 ? palette.accentGlow : '#FFFFFF',
          'spark'
        );
      }
      continue;
    }

    // Direct enemy orb hit on Hero
    const odx = orb.x - r.x;
    const ody = orb.y - (r.y + 0.95);
    if (r.invulnTimer <= 0 && odx * odx + ody * ody <= 0.85 * 0.85) {
      orb.active = false;
      if (cb.onDamage(state)) return true;
    }
  }

  // 3. Hero vs. Enemies (Bidirectional Blade Slash, Aerial Stomp/Dive-Slam, Body Damage)
  if (state.isTitleDemo) return false;

  for (let i = 0; i < state.enemies.length; i++) {
    const e = state.enemies[i];
    if (!e.alive) continue;

    if (
      heroSlashing &&
      e.x >= slashMinX &&
      e.x <= slashMaxX &&
      e.y + e.height >= r.y - 0.25 &&
      e.y <= r.y + 2.5
    ) {
      const label =
        e.kind === 'golem'
          ? 'GOLEM SLAIN'
          : e.kind === 'scarab'
            ? 'SCARAB SLASH'
            : 'SENTINEL SLASH';
      killEnemy(state, e, palette, cb, label, e.kind === 'golem' ? 420 : 300, 'slash', true);
      continue;
    }

    if (
      !r.grounded &&
      (r.diving || r.vy < -1.5) &&
      r.y >= e.y + e.height * 0.25 &&
      r.y <= e.y + e.height + 0.9 &&
      Math.abs(r.x - e.x) <= e.width * 0.65 + 0.75
    ) {
      const label = e.kind === 'scarab' ? 'SCARAB CRUSH' : 'AERIAL CRUSH';
      killEnemy(state, e, palette, cb, label, 300, 'slam', true);
      continue;
    }

    const eLeft = e.x - e.width * 0.42;
    const eRight = e.x + e.width * 0.42;
    const hLeft = r.x - 0.28;
    const hRight = r.x + 0.28;
    const hTop = r.y + (r.sliding ? 0.78 : 1.62);
    if (
      r.invulnTimer <= 0 &&
      hRight >= eLeft &&
      hLeft <= eRight &&
      hTop >= e.y + 0.1 &&
      r.y <= e.y + e.height - 0.12
    ) {
      e.alive = false;
      e.hitAnim = 0.01;
      if (cb.onDamage(state)) return true;
    }
  }

  return false;
}
