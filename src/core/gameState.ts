import {
  PARTICLE_POOL_SIZE,
  POPUP_POOL_SIZE,
  PROJECTILE_POOL_SIZE,
  RELICS,
  SLASH_POOL_SIZE,
} from './constants.ts';
import { spawnEnemyFromDef, updateEnemiesAndProjectiles, type CombatHelpers } from './enemies.ts';
import { createPlayer, damagePlayer, updatePlayer } from './player.ts';
import type {
  GameState,
  HudSnapshot,
  InputState,
  RelicId,
  RoomId,
} from './types.ts';
import { getParsedRoom } from '../world/citadelRooms.ts';

function makePools() {
  return {
    projectiles: Array.from({ length: PROJECTILE_POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      radius: 0.25,
      fromPlayer: false,
      damage: 1,
      life: 0,
      color: '#FF4D6D',
    })),
    slashes: Array.from({ length: SLASH_POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      facing: 1 as 1 | -1,
      combo: 0 as 0 | 1 | 2,
      isPogo: false,
      life: 0,
      maxLife: 0.16,
      color: '#FFE48F',
    })),
    particles: Array.from({ length: PARTICLE_POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      size: 0.1,
      life: 0,
      maxLife: 0.3,
      color: '#FFE08A',
      gravity: 12,
    })),
    popups: Array.from({ length: POPUP_POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      vy: 2.2,
      text: '',
      crit: false,
      color: '#FFFFFF',
      life: 0,
      maxLife: 0.75,
    })),
  };
}

export function createNewGame(startPhase: 'title' | 'playing' = 'title'): GameState {
  const room = getParsedRoom('ramparts');
  const player = createPlayer(room.defaultSpawnX, room.defaultSpawnY);
  const enemies = room.enemySpawns.map(spawnEnemyFromDef);
  const pools = makePools();

  return {
    phase: startPhase,
    time: 0,
    hitstopTimer: 0,
    slowMoTimer: 0,
    roomId: room.id,
    room,
    visitedRooms: ['ramparts'],
    clearedRooms: [],
    openedChests: [],
    relics: [],
    checkpointRoomId: 'ramparts',
    checkpointX: room.defaultSpawnX,
    checkpointY: room.defaultSpawnY,
    player,
    enemies,
    ...pools,
    camera: {
      x: player.x + 2.5,
      y: player.y + 2.2,
      shake: 0,
      flash: 0,
    },
    events: [],
    kills: 0,
    parries: 0,
    bossDefeated: false,
    roomBannerTimer: 2.4,
    interactHint: null,
  };
}

export function transitionToRoom(
  state: GameState,
  targetRoomId: RoomId,
  spawnX?: number,
  spawnY?: number
): void {
  const room = getParsedRoom(targetRoomId);
  // Restore already-opened chests in this room
  for (const chest of room.chests) {
    if (state.openedChests.includes(chest.id)) {
      chest.opened = true;
    }
  }
  state.roomId = room.id;
  state.room = room;
  if (!state.visitedRooms.includes(room.id)) {
    state.visitedRooms.push(room.id);
  }
  const sx = spawnX ?? room.defaultSpawnX;
  const sy = spawnY ?? room.defaultSpawnY;
  state.player.x = sx;
  state.player.y = sy;
  state.player.safeX = sx;
  state.player.safeY = sy;
  state.player.vx = 0;
  state.player.vy = 0;

  // Respawn room enemies unless room was cleared (or if boss room & boss defeated)
  if (state.clearedRooms.includes(room.id) || (room.id === 'throne' && state.bossDefeated)) {
    state.enemies = [];
  } else {
    state.enemies = room.enemySpawns.map(spawnEnemyFromDef);
  }

  // Clear transient projectiles & slashes
  for (const p of state.projectiles) p.active = false;
  for (const s of state.slashes) s.active = false;

  state.camera.x = sx + state.player.facing * 1.8;
  state.camera.y = sy + 2.2;
  state.roomBannerTimer = 2.4;
}

export function respawnAtCheckpoint(state: GameState): void {
  const p = state.player;
  p.hp = p.maxHp;
  p.flasks = p.maxFlasks;
  p.invulnTimer = 1.0;
  p.hurtTimer = 0;
  p.dodgeTimer = 0;
  p.attackTimer = 0;
  state.phase = 'playing';
  transitionToRoom(state, state.checkpointRoomId, state.checkpointX, state.checkpointY);
}

export function purchaseRelic(state: GameState, relicId: RelicId): boolean {
  if (state.relics.includes(relicId)) return false;
  const def = RELICS[relicId];
  if (state.player.soulShards < def.cost) return false;
  state.player.soulShards -= def.cost;
  state.relics.push(relicId);
  if (relicId === 'aegis_sigil') {
    state.player.maxHp += 2;
    state.player.hp = state.player.maxHp;
  }
  state.events.push({ type: 'shrine' });
  return true;
}

const HELPERS: CombatHelpers = {
  spawnParticle(state, x, y, z, vx, vy, vz, size, life, color, gravity = 16) {
    const slot = state.particles.find((pt) => !pt.active);
    if (!slot) return;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.size = size;
    slot.life = life;
    slot.maxLife = life;
    slot.color = color;
    slot.gravity = gravity;
  },
  spawnPopup(state, x, y, text, crit, color = '#FFFFFF') {
    const slot = state.popups.find((pp) => !pp.active) ?? state.popups[0];
    if (!slot) return;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.vy = crit ? 2.8 : 2.1;
    slot.text = text;
    slot.crit = crit;
    slot.color = color;
    slot.life = 0.80;
    slot.maxLife = 0.80;
  },
  damagePlayer(state, amount, knockDir, attackParryable = false, attacker) {
    return damagePlayer(state, amount, knockDir, attackParryable, attacker, HELPERS);
  },
};

export function stepGame(state: GameState, input: InputState, rawDt: number): void {
  state.events.length = 0;

  if (state.phase === 'title') {
    state.time += rawDt;
    // Gentle atmospheric camera pan on live 3D Citadel title screen
    state.camera.x = 7.5 + Math.sin(state.time * 0.28) * 3.5;
    state.camera.y = 4.6 + Math.cos(state.time * 0.22) * 0.4;
    return;
  }

  if (state.phase !== 'playing') return;

  if (state.roomBannerTimer > 0) {
    state.roomBannerTimer = Math.max(0, state.roomBannerTimer - rawDt);
  }
  state.camera.shake = Math.max(0, state.camera.shake - rawDt * 2.8);
  state.camera.flash = Math.max(0, state.camera.flash - rawDt * 2.4);

  // Hitstop freeze frames for crisp AAA melee impact weight (defensive dodge/parry cancels hitstop cleanly!)
  if (state.hitstopTimer > 0) {
    if (input.dodgePressed || input.parryPressed) {
      state.hitstopTimer = 0;
    } else {
      state.hitstopTimer = Math.max(0, state.hitstopTimer - rawDt);
      return;
    }
  }

  let dt = rawDt;
  if (state.slowMoTimer > 0) {
    state.slowMoTimer = Math.max(0, state.slowMoTimer - rawDt);
    dt *= 0.36;
  }
  state.time += dt;

  // 1. Update Player, Enemies & Projectiles
  updatePlayer(state, input, dt, HELPERS);
  updateEnemiesAndProjectiles(state, dt, HELPERS);

  // 2. Check Room Cleared & Boss Victory
  if (state.room.enemySpawns.length > 0 && state.enemies.every((e) => !e.alive)) {
    if (!state.clearedRooms.includes(state.roomId)) {
      state.clearedRooms.push(state.roomId);
    }
    if (state.roomId === 'throne' && state.bossDefeated && state.enemies.every((e) => e.deathTimer <= 0)) {
      state.phase = 'victory';
    }
  }

  // 3. Interactables: Treasure Chests & Sanctuary Shrine
  const p = state.player;
  state.interactHint = null;

  for (const chest of state.room.chests) {
    if (chest.opened) continue;
    if (Math.abs(p.x - chest.x) < 1.5 && Math.abs(p.y - chest.y) < 1.5) {
      state.interactHint = 'Press E to Open Chest';
      if (input.interactPressed) {
        chest.opened = true;
        state.openedChests.push(chest.id);
        p.soulShards += chest.rewardShards;
        state.events.push({ type: 'chest' });
        HELPERS.spawnPopup(state, chest.x, chest.y + 1.4, `+${chest.rewardShards} SHARDS`, true, '#FFE08A');
        if (chest.rewardRelic && !state.relics.includes(chest.rewardRelic)) {
          state.relics.push(chest.rewardRelic);
          if (chest.rewardRelic === 'aegis_sigil') {
            p.maxHp += 2;
            p.hp = p.maxHp;
          }
          HELPERS.spawnPopup(state, chest.x, chest.y + 2.0, `RELIC: ${RELICS[chest.rewardRelic].name}`, true, '#6EF3FF');
        }
        for (let k = 0; k < 18; k++) {
          HELPERS.spawnParticle(
            state,
            chest.x,
            chest.y + 0.6,
            0,
            (Math.random() - 0.5) * 6,
            3 + Math.random() * 5,
            (Math.random() - 0.5) * 4,
            0.13,
            0.65,
            '#FFE08A'
          );
        }
      }
    }
  }

  if (state.room.shrine && Math.abs(p.x - state.room.shrine.x) < 2.0 && Math.abs(p.y - state.room.shrine.y) < 1.8) {
    state.interactHint = 'Press E to Rest & Forge Relics';
    if (input.interactPressed) {
      p.hp = p.maxHp;
      p.flasks = p.maxFlasks;
      state.checkpointRoomId = state.roomId;
      state.checkpointX = state.room.shrine.x;
      state.checkpointY = state.room.shrine.y;
      state.phase = 'shrine';
      state.events.push({ type: 'shrine' });
    }
  }

  // 4. Seamless Room-to-Room Doorway Exits
  for (const exit of state.room.exits) {
    if (exit.side === 'right' && p.x >= state.room.width - 0.65) {
      transitionToRoom(state, exit.targetRoom, exit.targetSpawnX, exit.targetSpawnY);
      break;
    }
    if (exit.side === 'left' && p.x <= 0.65) {
      transitionToRoom(state, exit.targetRoom, exit.targetSpawnX, exit.targetSpawnY);
      break;
    }
  }

  // 5. Update Slashes, Particles & Damage Popups
  for (const s of state.slashes) {
    if (!s.active) continue;
    s.life -= dt;
    if (s.life <= 0) s.active = false;
  }
  for (const pt of state.particles) {
    if (!pt.active) continue;
    pt.life -= dt;
    if (pt.life <= 0) {
      pt.active = false;
      continue;
    }
    pt.vy -= pt.gravity * dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.z += pt.vz * dt;
  }
  for (const pp of state.popups) {
    if (!pp.active) continue;
    pp.life -= dt;
    if (pp.life <= 0) {
      pp.active = false;
      continue;
    }
    pp.y += pp.vy * dt;
    pp.vy *= Math.exp(-3.5 * dt);
  }

  // 6. Smooth Room-Clamped 3D Camera Follow
  const targetCamX = Math.max(8.0, Math.min(state.room.width - 8.0, p.x + p.facing * 2.1));
  const targetCamY = Math.max(5.5, Math.min(state.room.height - 5.2, p.y + 2.0));
  const lerp = 1 - Math.exp(-7.5 * rawDt);
  state.camera.x += (targetCamX - state.camera.x) * lerp;
  state.camera.y += (targetCamY - state.camera.y) * lerp;
}

export function getHudSnapshot(state: GameState): HudSnapshot {
  const p = state.player;
  const boss = state.enemies.find((e) => e.isBoss && e.alive);
  const dodgeCd = state.relics.includes('phantom_cloak') ? 0.68 * 0.65 : 0.68;

  return {
    phase: state.phase,
    roomId: state.roomId,
    roomName: state.room.name,
    roomSubtitle: state.room.subtitle,
    roomBannerAlpha: Math.min(1, state.roomBannerTimer / 0.6),
    hp: p.hp,
    maxHp: p.maxHp,
    flasks: p.flasks,
    maxFlasks: p.maxFlasks,
    soulShards: p.soulShards,
    dodgeReadyRatio: Math.max(0, Math.min(1, 1 - p.dodgeCooldown / dodgeCd)),
    parryReady: p.parryCooldown <= 0,
    relics: [...state.relics],
    visitedRooms: [...state.visitedRooms],
    kills: state.kills,
    parries: state.parries,
    time: state.time,
    interactHint: state.interactHint,
    activeBoss: boss
      ? {
          name: boss.name,
          hp: boss.hp,
          maxHp: boss.maxHp,
          phase2: boss.phase2,
        }
      : null,
  };
}
