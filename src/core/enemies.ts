import type { DamageNumber, EnergyOrb, EnemyKind, RunState, SlashArc, WorldEnemy } from './types.ts';
import type { WorldPalette } from '../world/palettes.ts';
import { sampleTerrain } from '../world/terrain.ts';

export const ORB_POOL_SIZE = 16;
export const SLASH_POOL_SIZE = 10;
export const DAMAGE_NUMBER_POOL_SIZE = 14;

export function getEnemyMaxHp(kind: EnemyKind): number {
  if (kind === 'golem') return 75;
  if (kind === 'scarab') return 50;
  return 25;
}

export function createDamageNumberPool(): DamageNumber[] {
  const pool: DamageNumber[] = [];
  for (let i = 0; i < DAMAGE_NUMBER_POOL_SIZE; i++) {
    pool.push({
      active: false,
      x: 0,
      y: 0,
      vy: 0,
      value: '',
      crit: false,
      life: 0,
      maxLife: 0.72,
    });
  }
  return pool;
}

export function spawnDamageNumber(
  state: RunState,
  x: number,
  y: number,
  value: string,
  crit = false
): void {
  if (state.isTitleDemo || !state.damageNumbers) return;
  const cursor = state.damageNumberCursor ?? 0;
  const dn = state.damageNumbers[cursor];
  state.damageNumberCursor = (cursor + 1) % state.damageNumbers.length;
  dn.active = true;
  dn.x = x + (Math.random() - 0.5) * 0.45;
  dn.y = y;
  dn.vy = crit ? 4.4 : 3.2;
  dn.value = value;
  dn.crit = crit;
  dn.maxLife = crit ? 0.85 : 0.68;
  dn.life = dn.maxLife;
}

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

function ensureEnemyCombatStats(e: WorldEnemy): void {
  if (e.maxHp === undefined) e.maxHp = e.isBoss ? 180 : getEnemyMaxHp(e.kind);
  if (e.hp === undefined) e.hp = e.maxHp;
  if (e.facing === undefined) e.facing = e.vx >= 0 ? 1 : -1;
}

function damageEnemy(
  state: RunState,
  e: WorldEnemy,
  damage: number,
  crit: boolean,
  palette: WorldPalette,
  cb: EnemyCallbacks,
  killLabel: string,
  killPts: number,
  slashKind: SlashArc['kind'],
  bounceHero: boolean,
  swingId?: number
): void {
  ensureEnemyCombatStats(e);
  if (swingId !== undefined && e.lastHitSwingId === swingId) return;
  if (swingId !== undefined) e.lastHitSwingId = swingId;

  const r = state.runner;
  const hitDir = e.x >= r.x ? 1 : -1;
  e.hp = Math.max(0, (e.hp ?? getEnemyMaxHp(e.kind)) - damage);
  e.hitFlashTimer = 0.12;
  e.staggerTimer = Math.max(e.staggerTimer ?? 0, crit ? 0.48 : 0.30);
  e.knockbackVx = hitDir * (crit ? 14.0 : 9.2);
  e.telegraphTimer = 0;
  e.lungeTimer = 0;

  const cx = e.x;
  const cy = e.y + e.height * 0.5;
  spawnDamageNumber(state, cx, e.y + e.height + 0.35, crit ? `${damage}!` : `${damage}`, crit);

  if (bounceHero && !r.grounded) {
    r.vy = Math.max(r.vy, 11.4);
  }

  if (e.hp > 0) {
    // Non-lethal stagger hit: crisp hitstop, directional sparks, light shake, combo credit
    state.hitstopTimer = Math.max(state.hitstopTimer, crit ? 0.048 : 0.036);
    state.camera.shake = Math.max(state.camera.shake, crit ? 0.22 : 0.14);
    state.lightPulse = Math.max(state.lightPulse, 0.25);
    state.events.push({ type: 'slash' });
    cb.registerTrick(state, crit ? 'HEAVY STRIKE' : 'STRIKE', 0.08, 90);
    for (let k = 0; k < 10; k++) {
      const a = (Math.random() - 0.5) * 1.4 + (hitDir > 0 ? 0 : Math.PI);
      const spd = 4.5 + Math.random() * 7.5;
      cb.spawnParticle(
        state,
        cx,
        cy,
        Math.cos(a) * spd,
        Math.sin(a) * spd + 1.8,
        0.16,
        0.34,
        k % 2 === 0 ? '#FFF4C2' : palette.accentGlow,
        'spark'
      );
    }
    return;
  }

  // Lethal Kill: dramatic tumble death animation, hitstop + brief kill slow-mo, dash/jump refresh!
  e.alive = false;
  e.hitAnim = 0.01;
  e.deathTimer = 0.42;
  e.vy = 5.4;
  e.knockbackVx = hitDir * 13.5;
  state.kills++;
  state.hitstopTimer = Math.max(state.hitstopTimer, 0.062);
  state.slowMoTimer = Math.max(state.slowMoTimer ?? 0, 0.095);
  state.camera.shake = Math.max(state.camera.shake, 0.30);
  state.camera.warp = Math.max(state.camera.warp, 0.48);
  state.lightPulse = Math.max(state.lightPulse, 0.48);
  state.events.push({ type: 'enemyKill' });

  r.dashCooldown = 0;
  r.jumpsUsed = Math.min(r.jumpsUsed, 1);
  if (state.kills % 3 === 0 && r.shieldPips < 3) {
    r.shieldPips = Math.min(3, r.shieldPips + 1);
    r.hasShield = r.shieldPips > 0;
  }

  const slashAng = slashKind === 'slam' ? 0 : r.facing > 0 ? -0.35 : Math.PI + 0.35;
  spawnSlashArc(state, cx, cy, slashAng, slashKind === 'slam' ? 2.6 : 2.15, slashKind, palette.accentGlow);
  cb.registerTrick(state, killLabel, 0.22, killPts);

  cb.spawnParticle(state, cx, cy, 0, 0, 0.72, 0.42, palette.accentGlow, 'ring');
  for (let k = 0; k < 22; k++) {
    const a = (k / 22) * Math.PI * 2 + (Math.random() - 0.5) * 0.2;
    const spd = 4.0 + Math.random() * 8.5;
    cb.spawnParticle(
      state,
      cx,
      cy,
      Math.cos(a) * spd + hitDir * 2.5,
      Math.sin(a) * spd + 1.8,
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
  const slamSwingId = (state.runner.swingId ?? 0) + 50000;
  for (let i = 0; i < state.enemies.length; i++) {
    const e = state.enemies[i];
    if (!e.alive) continue;
    if (Math.abs(e.x - x) <= radius && Math.abs(e.y - state.runner.y) <= 2.6) {
      damageEnemy(
        state,
        e,
        60,
        true,
        palette,
        cb,
        e.kind === 'scarab' ? 'SCARAB CRUSH' : 'SLAM KILL',
        320,
        'slam',
        false,
        slamSwingId
      );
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

  if (state.damageNumbers) {
    for (let i = 0; i < state.damageNumbers.length; i++) {
      const dn = state.damageNumbers[i];
      if (!dn.active) continue;
      dn.life -= dt;
      if (dn.life <= 0) {
        dn.active = false;
        continue;
      }
      dn.y += dn.vy * dt;
      dn.vy *= Math.exp(-3.8 * dt);
    }
  }

  const r = state.runner;
  const facing = r.facing || 1;
  const heroSlashing = r.slashTimer > 0 || r.dashing || state.overdrive;

  // 1. Update Enemies (alive AI + dying tumble animations!)
  for (let i = 0; i < state.enemies.length; i++) {
    const e = state.enemies[i];
    ensureEnemyCombatStats(e);

    if (e.hitFlashTimer && e.hitFlashTimer > 0) {
      e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
    }

    if (!e.alive) {
      if (e.hitAnim > 0) e.hitAnim += dt;
      if (e.deathTimer && e.deathTimer > 0) {
        e.deathTimer = Math.max(0, e.deathTimer - dt);
        const kb = e.knockbackVx ?? 0;
        e.x += kb * dt;
        e.knockbackVx = kb * Math.exp(-5.0 * dt);
        e.vy -= 26.0 * dt;
        e.y += e.vy * dt;
      }
      continue;
    }

    // Apply decaying directional knockback (respecting ledges for ground enemies!)
    if (e.knockbackVx && Math.abs(e.knockbackVx) > 0.08) {
      const nextX = e.x + e.knockbackVx * dt;
      if (e.kind === 'scarab') {
        const gNext = sampleTerrain(state.spans, nextX);
        if (gNext.solid) {
          e.x = nextX;
          e.y = gNext.y;
        } else {
          e.knockbackVx = 0;
        }
      } else {
        e.x = nextX;
      }
      e.knockbackVx *= Math.exp(-9.0 * dt);
    } else {
      e.knockbackVx = 0;
    }

    if (e.staggerTimer && e.staggerTimer > 0) {
      e.staggerTimer = Math.max(0, e.staggerTimer - dt);
      continue;
    }

    const distX = r.x - e.x;
    const absDist = Math.abs(distX);

    if (e.kind === 'drone') {
      e.facing = distX >= 0 ? 1 : -1;
      e.y = e.baseY + Math.sin(state.time * 3.0 + e.phase) * 0.45;
      e.telegraphTimer = absDist < 12 ? Math.max(0, 1 - absDist / 12) : 0;
      // Subtle aggro drift toward hero within 3.2m of anchor when hero approaches
      if (!state.isTitleDemo && absDist < 11.5 && absDist > 2.2) {
        const targetX = Math.max(e.baseX - 3.2, Math.min(e.baseX + 3.2, r.x));
        e.x += Math.sign(targetX - e.x) * Math.min(Math.abs(targetX - e.x), 2.8 * dt);
      }
    } else if (e.kind === 'scarab') {
      const inAggro = !state.isTitleDemo && absDist < 9.0 && Math.abs(r.y - e.y) < 2.8;
      if (e.lungeTimer && e.lungeTimer > 0) {
        e.lungeTimer = Math.max(0, e.lungeTimer - dt);
        const dir = e.facing ?? (distX >= 0 ? 1 : -1);
        const nextX = e.x + dir * 10.5 * dt;
        const gNext = sampleTerrain(state.spans, nextX + dir * 0.8);
        if (gNext.solid && Math.abs(nextX - e.baseX) <= e.patrolRange + 3.2) {
          e.x = nextX;
          e.y = gNext.y;
        } else {
          e.lungeTimer = 0;
        }
        e.telegraphTimer = 0.25;
      } else if (inAggro && absDist > 1.8) {
        if (e.telegraphTimer < 0.25) {
          e.facing = distX >= 0 ? 1 : -1;
        }
        e.telegraphTimer = Math.min(1, e.telegraphTimer + dt * 2.0);
        if (e.telegraphTimer >= 1) {
          e.lungeTimer = 0.34;
          e.telegraphTimer = 0;
        }
      } else {
        e.telegraphTimer = Math.max(0, e.telegraphTimer - dt * 2.5);
        const stepX = e.x + e.vx * dt;
        const dir = Math.sign(e.vx || -1);
        const edgeCheck = sampleTerrain(state.spans, stepX + dir * 0.9);
        if (!edgeCheck.solid || stepX > e.baseX + e.patrolRange) {
          e.vx = -Math.abs(e.vx || 3.4);
          e.facing = -1;
        } else if (stepX < e.baseX - e.patrolRange) {
          e.vx = Math.abs(e.vx || 3.4);
          e.facing = 1;
        } else {
          e.x = stepX;
          e.facing = dir >= 0 ? 1 : -1;
        }
        const g = sampleTerrain(state.spans, e.x);
        if (g.solid) e.y = g.y;
      }
    } else if (e.kind === 'golem') {
      if (e.telegraphTimer < 0.25) {
        e.facing = distX >= 0 ? 1 : -1;
      }
      e.y = e.baseY + Math.sin(state.time * 2.2 + e.phase) * 0.34;
      const enraged = Boolean(e.isBoss && (e.hp ?? 180) <= (e.maxHp ?? 180) * 0.5);
      if (!state.isTitleDemo && absDist > 4.2 && absDist < 26.0) {
        e.fireCooldown -= dt * (enraged ? 1.38 : 1.0);
        e.telegraphTimer = e.fireCooldown <= 0.58 ? 1 - Math.max(0, e.fireCooldown) / 0.58 : 0;
        if (e.fireCooldown <= 0) {
          e.fireCooldown = e.isBoss ? 2.1 : 2.35;
          e.telegraphTimer = 0;
          state.events.push({ type: 'orbFire' });
          const dirToHero = distX >= 0 ? 1 : -1;
          spawnEnergyOrb(state, e.x + dirToHero * 1.15, e.y + 1.15, dirToHero * 11.8, 0, e.id, palette.hazardGlow);
          if (e.isBoss) {
            // Boss launches a second higher arc orb when enraged or in boss arena!
            spawnEnergyOrb(
              state,
              e.x + dirToHero * 1.15,
              e.y + 2.05,
              dirToHero * (enraged ? 13.5 : 10.2),
              enraged ? -0.9 : 0.4,
              e.id,
              palette.hazardGlow
            );
          }
        }
      } else {
        e.telegraphTimer = 0;
      }
    }
  }

  // Bidirectional slash reach in front of hero
  const slashMinX = facing > 0 ? r.x - 0.75 : r.x - 3.65;
  const slashMaxX = facing > 0 ? r.x + 3.65 : r.x + 0.75;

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
        if (dx * dx + dy * dy <= 2.3 * 2.3) {
          orb.active = false;
          damageEnemy(state, e, 100, true, palette, cb, 'DEFLECT KILL', 500, 'parry', false);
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
      Math.abs(orb.y - (r.y + 1.0)) <= 1.85
    ) {
      orb.parried = true;
      const deflectDir = orb.vx !== 0 ? -Math.sign(orb.vx) : facing;
      orb.vx = deflectDir * 36.0;
      orb.vy = 0;
      orb.life = 2.0;
      orb.maxLife = 2.0;
      orb.color = palette.accentGlow;
      state.hitstopTimer = 0.068;
      state.slowMoTimer = 0.11;
      state.camera.shake = Math.max(state.camera.shake, 0.34);
      state.camera.warp = Math.max(state.camera.warp, 0.72);
      state.lightPulse = 0.65;
      state.parries++;
      r.attackKind = 'parry';
      r.dashCooldown = 0;
      r.jumpsUsed = Math.min(r.jumpsUsed, 1);
      r.shieldPips = Math.min(3, r.shieldPips + 1);
      r.hasShield = r.shieldPips > 0;
      spawnDamageNumber(state, orb.x, orb.y + 0.6, 'PARRY!', true);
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

  // 3. Hero vs. Enemies (Bidirectional 3-Hit Blade Combo, Backstab Crits, Dash-Strike, Aerial Pogo/Crush)
  if (state.isTitleDemo) return false;

  const isHeavyHit = r.dashing || state.overdrive || r.slashCombo === 3;
  const baseSlashDmg = state.overdrive ? 80 : r.dashing ? 55 : r.slashCombo === 3 ? 45 : 25;
  const activeSwingId = state.overdrive ? undefined : (r.swingId ?? 0);

  for (let i = 0; i < state.enemies.length; i++) {
    const e = state.enemies[i];
    if (!e.alive) continue;

    if (
      heroSlashing &&
      e.x >= slashMinX &&
      e.x <= slashMaxX &&
      e.y + e.height >= r.y - 0.25 &&
      e.y <= r.y + 2.55
    ) {
      const isBackstab = !r.dashing && e.facing !== undefined && Math.sign(e.x - r.x) === e.facing;
      const finalDmg = isBackstab ? Math.round(baseSlashDmg * 1.5) : baseSlashDmg;
      const label = isBackstab
        ? 'BACKSTAB CRIT'
        : e.isBoss
          ? 'GUARDIAN VANQUISHED'
          : e.kind === 'golem'
            ? 'GOLEM SLAIN'
            : e.kind === 'scarab'
              ? 'SCARAB SLASH'
              : 'SENTINEL SLASH';
      damageEnemy(
        state,
        e,
        finalDmg,
        isHeavyHit || isBackstab,
        palette,
        cb,
        label,
        e.isBoss ? 1200 : e.kind === 'golem' ? 420 : 300,
        'slash',
        true,
        activeSwingId
      );
      continue;
    }

    if (
      !r.grounded &&
      (r.diving || r.vy < -1.5) &&
      r.y >= e.y + e.height * 0.22 &&
      r.y <= e.y + e.height + 0.95 &&
      Math.abs(r.x - e.x) <= e.width * 0.65 + 0.75
    ) {
      const label = e.kind === 'scarab' ? 'SCARAB CRUSH' : 'AERIAL CRUSH';
      damageEnemy(state, e, r.diving ? 60 : 35, true, palette, cb, label, 300, 'slam', true);
      continue;
    }

    // Staggered enemies NEVER deal cheap contact damage!
    if ((e.staggerTimer ?? 0) > 0) continue;

    const eLeft = e.x - e.width * 0.36;
    const eRight = e.x + e.width * 0.36;
    const hLeft = r.x - 0.26;
    const hRight = r.x + 0.26;
    const hTop = r.y + (r.sliding ? 0.78 : 1.62);
    if (
      r.invulnTimer <= 0 &&
      hRight >= eLeft &&
      hLeft <= eRight &&
      hTop >= e.y + 0.1 &&
      r.y <= e.y + e.height - 0.12
    ) {
      e.knockbackVx = (e.x >= r.x ? 1 : -1) * 7.5;
      e.staggerTimer = 0.45;
      if (cb.onDamage(state)) return true;
    }
  }

  return false;
}
