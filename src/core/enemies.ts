import {
  GRAVITY,
  MAX_FALL_SPEED,
} from './constants.ts';
import { hasFloorAt, moveAabbInRoom } from './tilemap.ts';
import type {
  EnemySpawn,
  EnemyState,
  GameState,
  ProjectileState,
} from './types.ts';

export function spawnEnemyFromDef(def: EnemySpawn): EnemyState {
  if (def.kind === 'swordsman') {
    return {
      id: def.id,
      kind: 'swordsman',
      isBoss: false,
      name: 'Hollow Swordsman',
      x: def.x,
      y: def.y,
      vx: 0,
      vy: 0,
      w: 0.72,
      h: 1.65,
      facing: -1,
      grounded: false,
      patrolMinX: def.patrolMinX,
      patrolMaxX: def.patrolMaxX,
      hp: 65,
      maxHp: 65,
      poise: 30,
      maxPoise: 30,
      alive: true,
      phase2: false,
      aiState: 'patrol',
      stateTimer: 0.5,
      attackCooldown: 0.4,
      attackPattern: 0,
      hitFlashTimer: 0,
      deathTimer: 0,
      lastHitSwingId: -1,
      animTime: Math.random() * 6,
      didHitThisSwing: false,
    };
  }
  if (def.kind === 'archer') {
    return {
      id: def.id,
      kind: 'archer',
      isBoss: false,
      name: 'Citadel Archer',
      x: def.x,
      y: def.y,
      vx: 0,
      vy: 0,
      w: 0.68,
      h: 1.58,
      facing: -1,
      grounded: false,
      patrolMinX: def.patrolMinX,
      patrolMaxX: def.patrolMaxX,
      hp: 48,
      maxHp: 48,
      poise: 20,
      maxPoise: 20,
      alive: true,
      phase2: false,
      aiState: 'patrol',
      stateTimer: 0.5,
      attackCooldown: 0.8,
      attackPattern: 0,
      hitFlashTimer: 0,
      deathTimer: 0,
      lastHitSwingId: -1,
      animTime: Math.random() * 6,
      didHitThisSwing: false,
    };
  }
  if (def.kind === 'brute') {
    return {
      id: def.id,
      kind: 'brute',
      isBoss: false,
      name: 'Shielded Brute',
      x: def.x,
      y: def.y,
      vx: 0,
      vy: 0,
      w: 0.96,
      h: 1.95,
      facing: -1,
      grounded: false,
      patrolMinX: def.patrolMinX,
      patrolMaxX: def.patrolMaxX,
      hp: 110,
      maxHp: 110,
      poise: 55,
      maxPoise: 55,
      alive: true,
      phase2: false,
      aiState: 'patrol',
      stateTimer: 0.6,
      attackCooldown: 0.6,
      attackPattern: 0,
      hitFlashTimer: 0,
      deathTimer: 0,
      lastHitSwingId: -1,
      animTime: Math.random() * 6,
      didHitThisSwing: false,
    };
  }
  // Towering 2-Phase 3D Boss: The Sun-King Warden
  return {
    id: def.id,
    kind: 'sunking',
    isBoss: true,
    name: 'THE SUN-KING WARDEN',
    x: def.x,
    y: def.y,
    vx: 0,
    vy: 0,
    w: 1.25,
    h: 2.55,
    facing: -1,
    grounded: false,
    patrolMinX: 3.0,
    patrolMaxX: 30.0,
    hp: 340,
    maxHp: 340,
    poise: 90,
    maxPoise: 90,
    alive: true,
    phase2: false,
    aiState: 'chase',
    stateTimer: 0.8,
    attackCooldown: 1.0,
    attackPattern: 0,
    hitFlashTimer: 0,
    deathTimer: 0,
    lastHitSwingId: -1,
    animTime: 0,
    didHitThisSwing: false,
  };
}

export interface CombatHelpers {
  spawnParticle: (
    state: GameState,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    size: number,
    life: number,
    color: string,
    gravity?: number
  ) => void;
  spawnPopup: (state: GameState, x: number, y: number, text: string, crit: boolean, color?: string) => void;
  damagePlayer: (state: GameState, amount: number, knockDir: number, attackParryable?: boolean, attacker?: EnemyState) => boolean;
}

export function spawnProjectile(
  state: GameState,
  x: number,
  y: number,
  vx: number,
  vy: number,
  fromPlayer: boolean,
  damage: number,
  color: string
): void {
  const slot = state.projectiles.find((p) => !p.active);
  if (!slot) return;
  slot.active = true;
  slot.x = x;
  slot.y = y;
  slot.vx = vx;
  slot.vy = vy;
  slot.radius = 0.28;
  slot.fromPlayer = fromPlayer;
  slot.damage = damage;
  slot.life = 3.2;
  slot.color = color;
}

export function applyDamageToEnemy(
  state: GameState,
  e: EnemyState,
  rawDamage: number,
  fromX: number,
  isCrit: boolean,
  isFinisher: boolean,
  helpers: CombatHelpers,
  swingId?: number,
  bypassShield = false
): 'hit' | 'blocked' | 'kill' | 'ignored' {
  if (!e.alive) return 'ignored';
  if (swingId !== undefined && e.lastHitSwingId === swingId) return 'ignored';
  if (swingId !== undefined) e.lastHitSwingId = swingId;

  const hitDir = e.x >= fromX ? 1 : -1;
  // Backstab if player strikes from behind the enemy's facing direction!
  const isBackstab = hitDir === e.facing && e.aiState !== 'stagger';

  // Shielded Brute blocks frontal slashes unless staggered, backstabbed, or bypassed!
  if (
    e.kind === 'brute' &&
    !bypassShield &&
    !isBackstab &&
    e.aiState !== 'stagger' &&
    e.aiState !== 'recover' &&
    hitDir !== e.facing
  ) {
    e.vx = hitDir * 2.5;
    state.hitstopTimer = Math.max(state.hitstopTimer, 0.035);
    state.events.push({ type: 'parry' });
    helpers.spawnPopup(state, e.x, e.y + e.h + 0.35, 'BLOCKED', false, '#9CC5FF');
    for (let k = 0; k < 6; k++) {
      helpers.spawnParticle(
        state,
        e.x - hitDir * 0.4,
        e.y + 1.0,
        0.2,
        -hitDir * (3 + Math.random() * 4),
        2 + Math.random() * 4,
        (Math.random() - 0.5) * 2,
        0.11,
        0.28,
        '#B8D8FF'
      );
    }
    return 'blocked';
  }

  let dmg = rawDamage;
  if (state.relics.includes('ember_edge')) dmg = Math.round(dmg * 1.35);
  let finalCrit = isCrit || isBackstab || e.aiState === 'stagger';
  if (e.aiState === 'stagger') {
    dmg = Math.round(dmg * 1.85); // Riposte crit!
  } else if (isBackstab) {
    dmg = Math.round(dmg * 1.5);
  }

  e.hp = Math.max(0, e.hp - dmg);
  e.hitFlashTimer = 0.13;
  e.poise -= finalCrit ? 35 : isFinisher ? 28 : 16;

  // Boss Phase 2 enrage at <= 50% HP!
  if (e.isBoss && !e.phase2 && e.hp > 0 && e.hp <= e.maxHp * 0.5) {
    e.phase2 = true;
    state.camera.shake = Math.max(state.camera.shake, 0.45);
    state.camera.flash = Math.max(state.camera.flash, 0.45);
    state.events.push({ type: 'bossRoar' });
    helpers.spawnPopup(state, e.x, e.y + e.h + 0.6, 'PHASE II · ENRAGED', true, '#FF4D6D');
  }

  const label = e.aiState === 'stagger' ? `RIPOSTE ${dmg}!` : isBackstab ? `BACKSTAB ${dmg}!` : finalCrit ? `${dmg}!` : `${dmg}`;
  helpers.spawnPopup(
    state,
    e.x,
    e.y + e.h + 0.35,
    label,
    finalCrit,
    finalCrit ? '#FFE08A' : '#FFFFFF'
  );

  // Poise break staggers enemy!
  if (e.hp > 0 && e.poise <= 0 && e.aiState !== 'stagger') {
    e.poise = e.maxPoise;
    e.aiState = 'stagger';
    e.stateTimer = e.isBoss ? 0.55 : 0.85;
    e.vx = hitDir * (e.isBoss ? 3.5 : 7.5);
  } else if (e.hp > 0) {
    e.vx = hitDir * (e.isBoss ? 1.8 : 5.2);
  }

  // Sun-Drinker Fang relic leech on Riposte or Finisher kill
  if (
    state.relics.includes('sundrinker_fang') &&
    (e.aiState === 'stagger' || (e.hp === 0 && isFinisher)) &&
    state.player.hp < state.player.maxHp
  ) {
    state.player.hp = Math.min(state.player.maxHp, state.player.hp + 1);
    helpers.spawnPopup(state, state.player.x, state.player.y + 1.9, '+1 HP', false, '#FF5C8A');
  }

  // Impact sparks & hitstop
  const sparkColor = state.relics.includes('ember_edge') ? '#FF8C42' : finalCrit ? '#FFE08A' : '#FFF4D6';
  for (let k = 0; k < (finalCrit ? 14 : 8); k++) {
    const a = (Math.random() - 0.5) * 1.5 + (hitDir > 0 ? 0 : Math.PI);
    const spd = 4 + Math.random() * 8;
    helpers.spawnParticle(
      state,
      e.x,
      e.y + e.h * 0.55,
      (Math.random() - 0.5) * 0.4,
      Math.cos(a) * spd,
      Math.sin(a) * spd + 2.2,
      (Math.random() - 0.5) * 3,
      0.12,
      0.34,
      sparkColor
    );
  }

  if (e.hp <= 0) {
    e.alive = false;
    e.aiState = 'dead';
    e.deathTimer = e.isBoss ? 1.1 : 0.45;
    e.vx = hitDir * 7.0;
    e.vy = 5.5;
    state.kills++;
    const shardDrop = e.isBoss ? 120 : e.kind === 'brute' ? 28 : 16;
    state.player.soulShards += shardDrop;
    helpers.spawnPopup(state, e.x, e.y + 1.2, `+${shardDrop} SHARDS`, false, '#6EF3FF');
    state.hitstopTimer = Math.max(state.hitstopTimer, e.isBoss ? 0.14 : 0.065);
    state.slowMoTimer = Math.max(state.slowMoTimer, e.isBoss ? 0.55 : 0.10);
    state.camera.shake = Math.max(state.camera.shake, e.isBoss ? 0.65 : 0.28);
    state.events.push({ type: 'kill', isBoss: e.isBoss });

    if (e.isBoss) {
      state.bossDefeated = true;
      for (let k = 0; k < 36; k++) {
        const ang = (k / 36) * Math.PI * 2;
        const spd = 4 + Math.random() * 11;
        helpers.spawnParticle(
          state,
          e.x,
          e.y + 1.4,
          (Math.random() - 0.5) * 0.6,
          Math.cos(ang) * spd,
          Math.sin(ang) * spd + 3,
          (Math.random() - 0.5) * 5,
          0.18,
          0.85,
          k % 2 === 0 ? '#FFE08A' : '#FF5E7E'
        );
      }
    }
    return 'kill';
  }

  state.hitstopTimer = Math.max(state.hitstopTimer, finalCrit ? 0.055 : 0.04);
  state.camera.shake = Math.max(state.camera.shake, finalCrit ? 0.22 : 0.12);
  state.events.push({ type: 'hit', crit: finalCrit });
  return 'hit';
}

export function updateEnemiesAndProjectiles(
  state: GameState,
  dt: number,
  helpers: CombatHelpers
): void {
  const p = state.player;
  const room = state.room;

  for (let i = 0; i < state.enemies.length; i++) {
    const e = state.enemies[i];
    e.animTime += dt;
    if (e.hitFlashTimer > 0) e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);

    if (!e.alive) {
      if (e.deathTimer > 0) {
        e.deathTimer = Math.max(0, e.deathTimer - dt);
        e.vy = Math.max(MAX_FALL_SPEED, e.vy - GRAVITY * dt);
        e.x += e.vx * dt;
        e.y += e.vy * dt;
      }
      continue;
    }

    e.attackCooldown = Math.max(0, e.attackCooldown - dt);
    e.stateTimer = Math.max(0, e.stateTimer - dt);

    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);
    const dirToPlayer: 1 | -1 = dx >= 0 ? 1 : -1;

    if (e.aiState === 'stagger') {
      e.vx *= Math.exp(-9 * dt);
      if (e.stateTimer <= 0) {
        e.aiState = 'chase';
      }
    } else if (e.aiState === 'recover') {
      e.vx *= Math.exp(-10 * dt);
      if (e.stateTimer <= 0) {
        e.aiState = 'chase';
      }
    } else if (e.kind === 'swordsman' || e.kind === 'brute') {
      const aggroRange = e.kind === 'brute' ? 10.5 : 9.5;
      const attackRange = e.kind === 'brute' ? 2.4 : 2.1;
      const moveSpd = e.kind === 'brute' ? 3.2 : 4.6;

      if (e.aiState === 'windup') {
        e.vx *= Math.exp(-12 * dt);
        if (e.stateTimer <= 0) {
          e.aiState = 'attack';
          e.stateTimer = 0.22;
          e.didHitThisSwing = false;
          e.vx = e.facing * (e.kind === 'brute' ? 7.5 : 9.2);
          state.events.push({ type: 'slash', combo: 1 });
        }
      } else if (e.aiState === 'attack') {
        e.vx *= Math.exp(-7 * dt);
        if (!e.didHitThisSwing && absDx < attackRange + 0.55 && absDy < 1.55 && Math.sign(dx || e.facing) === e.facing) {
          e.didHitThisSwing = true;
          helpers.damagePlayer(state, e.kind === 'brute' ? 2 : 1, e.facing, true, e);
        }
        if (e.stateTimer <= 0) {
          e.aiState = 'recover';
          e.stateTimer = e.kind === 'brute' ? 0.65 : 0.48;
          e.attackCooldown = e.kind === 'brute' ? 1.15 : 0.85;
        }
      } else if (absDx < aggroRange && absDy < 3.5) {
        e.aiState = 'chase';
        e.facing = dirToPlayer;
        if (absDx <= attackRange && e.attackCooldown <= 0) {
          e.aiState = 'windup';
          e.stateTimer = e.kind === 'brute' ? 0.55 : 0.42;
          e.vx = 0;
        } else if (absDx > attackRange * 0.75) {
          const nextStepX = e.x + dirToPlayer * 0.65;
          e.vx = hasFloorAt(room, nextStepX, e.y) ? dirToPlayer * moveSpd : 0;
        } else {
          e.vx = 0;
        }
      } else {
        e.aiState = 'patrol';
        if (e.x <= e.patrolMinX) e.facing = 1;
        if (e.x >= e.patrolMaxX) e.facing = -1;
        const nextStepX = e.x + e.facing * 0.65;
        if (!hasFloorAt(room, nextStepX, e.y)) {
          e.facing = e.facing === 1 ? -1 : 1;
        }
        e.vx = e.facing * (moveSpd * 0.45);
      }
    } else if (e.kind === 'archer') {
      if (e.aiState === 'windup') {
        e.vx = 0;
        if (e.stateTimer <= 0) {
          e.aiState = 'recover';
          e.stateTimer = 0.55;
          e.attackCooldown = 1.65;
          spawnProjectile(
            state,
            e.x + e.facing * 0.6,
            e.y + 1.05,
            e.facing * 12.2,
            0,
            false,
            1,
            '#FF4D6D'
          );
          state.events.push({ type: 'slash', combo: 0 });
        }
      } else if (absDx < 13.5 && absDy < 4.0) {
        e.facing = dirToPlayer;
        if (absDx < 3.2 && hasFloorAt(room, e.x - dirToPlayer * 0.7, e.y)) {
          e.vx = -dirToPlayer * 3.8; // Backpedal away from player!
        } else {
          e.vx = 0;
        }
        if (e.attackCooldown <= 0) {
          e.aiState = 'windup';
          e.stateTimer = 0.52;
          e.vx = 0;
        }
      } else {
        e.vx = 0;
      }
    } else if (e.kind === 'sunking') {
      // 2-Phase Towering 3D Boss: The Sun-King Warden!
      const speedMult = e.phase2 ? 1.32 : 1.0;
      if (e.aiState === 'windup') {
        e.vx *= Math.exp(-10 * dt);
        if (e.stateTimer <= 0) {
          e.didHitThisSwing = false;
          if (e.attackPattern === 0) {
            // Pattern 0: Sweeping Solar Cleave Lunge (Parryable!)
            e.aiState = 'attack';
            e.stateTimer = 0.28;
            e.vx = e.facing * 13.5 * speedMult;
            state.events.push({ type: 'slash', combo: 2 });
          } else if (e.attackPattern === 1) {
            // Pattern 1: Leaping Ground-Slam Shockwave!
            e.aiState = 'leap';
            e.vy = 14.5;
            e.vx = dirToPlayer * Math.min(10.5, absDx * 1.1);
            e.stateTimer = 1.2;
          } else {
            // Pattern 2: Solar Wave Projectile Volley (Deflectable!)
            e.aiState = 'recover';
            e.stateTimer = 0.55;
            e.attackCooldown = e.phase2 ? 0.95 : 1.3;
            spawnProjectile(state, e.x + e.facing * 0.9, e.y + 1.1, e.facing * 12.5, 0, false, 1, '#FF8C42');
            if (e.phase2) {
              spawnProjectile(state, e.x + e.facing * 0.9, e.y + 2.0, e.facing * 10.5, -1.2, false, 1, '#FF4D6D');
            }
            state.events.push({ type: 'slash', combo: 2 });
          }
        }
      } else if (e.aiState === 'attack') {
        e.vx *= Math.exp(-6 * dt);
        if (!e.didHitThisSwing && absDx < 2.9 && absDy < 2.1) {
          e.didHitThisSwing = true;
          helpers.damagePlayer(state, 1, e.facing, true, e);
        }
        if (e.stateTimer <= 0) {
          e.aiState = 'recover';
          e.stateTimer = e.phase2 ? 0.42 : 0.62;
          e.attackCooldown = e.phase2 ? 0.78 : 1.12;
        }
      } else if (e.aiState === 'leap') {
        if (e.grounded && e.vy <= 0 && e.stateTimer < 1.05) {
          // Ground Slam Shockwave Impact!
          state.camera.shake = Math.max(state.camera.shake, 0.48);
          state.events.push({ type: 'land' });
          spawnProjectile(state, e.x - 0.8, e.y + 0.45, -10.8, 0, false, 1, '#FF6B35');
          spawnProjectile(state, e.x + 0.8, e.y + 0.45, 10.8, 0, false, 1, '#FF6B35');
          if (absDx < 2.8 && absDy < 1.4) {
            helpers.damagePlayer(state, 1, dirToPlayer, false, e);
          }
          e.aiState = 'recover';
          e.stateTimer = e.phase2 ? 0.48 : 0.72;
          e.attackCooldown = e.phase2 ? 0.85 : 1.2;
          e.vx = 0;
        }
      } else {
        e.aiState = 'chase';
        e.facing = dirToPlayer;
        if (e.attackCooldown <= 0 && absDx < 16.0) {
          e.attackPattern = (e.attackPattern + 1) % 3;
          e.aiState = 'windup';
          e.stateTimer = e.phase2 ? 0.42 : 0.56;
          e.vx = 0;
        } else if (absDx > 2.6) {
          e.vx = dirToPlayer * 4.4 * speedMult;
        } else {
          e.vx = 0;
        }
      }
    }

    // Apply gravity & AABB tile collision for enemy
    e.vy = Math.max(MAX_FALL_SPEED, e.vy - GRAVITY * dt);
    const move = moveAabbInRoom(room, e.x, e.y, e.vx, e.vy, e.w, e.h, dt, false);
    e.x = move.x;
    e.y = move.y;
    e.vx = move.vx;
    e.vy = move.vy;
    e.grounded = move.grounded;

    // Gentle body contact check (disabled during stagger/windup/recover so combat feels fair!)
    if (
      e.aiState !== 'stagger' &&
      e.aiState !== 'recover' &&
      Math.abs(p.x - e.x) < (p.w + e.w) * 0.42 &&
      p.y < e.y + e.h - 0.15 &&
      p.y + p.h > e.y + 0.15
    ) {
      helpers.damagePlayer(state, 1, p.x >= e.x ? 1 : -1, false, e);
    }
  }

  // Update Projectiles (deflectable via Parry or Sword Slash!)
  for (let i = 0; i < state.projectiles.length; i++) {
    const proj: ProjectileState = state.projectiles[i];
    if (!proj.active) continue;
    proj.life -= dt;
    if (proj.life <= 0) {
      proj.active = false;
      continue;
    }
    proj.x += proj.vx * dt;
    proj.y += proj.vy * dt;

    // Wall impact check
    const tx = Math.floor(proj.x);
    const ty = Math.floor(proj.y);
    if (tx < 0 || tx >= room.width || ty < 0 || ty >= room.height || room.tiles[ty * room.width + tx] === 'solid') {
      proj.active = false;
      for (let k = 0; k < 5; k++) {
        helpers.spawnParticle(
          state,
          proj.x,
          proj.y,
          0,
          (Math.random() - 0.5) * 6,
          1 + Math.random() * 4,
          (Math.random() - 0.5) * 2,
          0.09,
          0.24,
          proj.color
        );
      }
      continue;
    }

    if (proj.fromPlayer) {
      // Reflected projectile hits enemies for massive Deflect Crit!
      for (let j = 0; j < state.enemies.length; j++) {
        const e = state.enemies[j];
        if (!e.alive) continue;
        if (Math.abs(proj.x - e.x) < e.w * 0.7 && proj.y >= e.y && proj.y <= e.y + e.h) {
          proj.active = false;
          applyDamageToEnemy(state, e, 65, proj.x, true, true, helpers, undefined, true);
          break;
        }
      }
    } else {
      // Enemy projectile vs Player Parry / Slash Deflect / Hit
      const hitHero =
        Math.abs(proj.x - p.x) < p.w * 0.75 + proj.radius &&
        proj.y >= p.y &&
        proj.y <= p.y + p.h;
      if (!hitHero) continue;

      if (p.parryTimer > 0) {
        // PERFECT DEFLECT! Reflect projectile back at 1.6x speed!
        proj.fromPlayer = true;
        proj.vx = -proj.vx * 1.6;
        proj.vy = 0;
        proj.color = '#6EF3FF';
        proj.life = 2.5;
        p.parrySuccessTimer = 0.28;
        p.parryCooldown = 0;
        state.parries++;
        state.hitstopTimer = Math.max(state.hitstopTimer, 0.08);
        state.camera.shake = Math.max(state.camera.shake, 0.28);
        state.camera.flash = Math.max(state.camera.flash, 0.35);
        state.events.push({ type: 'parry' });
        helpers.spawnPopup(state, p.x, p.y + 1.9, 'DEFLECT!', true, '#6EF3FF');
      } else {
        const hit = helpers.damagePlayer(state, proj.damage, Math.sign(proj.vx || 1), false);
        if (hit) proj.active = false;
      }
    }
  }
}
