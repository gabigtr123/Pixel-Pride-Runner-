import {
  AIR_ACCEL,
  AIR_DECEL,
  ATTACK_COOLDOWN,
  ATTACK_DURATION,
  BASE_DAMAGE,
  BASE_MAX_FLASKS,
  BASE_MAX_HP,
  COMBO_WINDOW,
  COYOTE_TIME,
  DODGE_COOLDOWN,
  DODGE_DURATION,
  DODGE_SPEED,
  DOUBLE_JUMP_VEL,
  FALL_GRAVITY_MULT,
  GRAVITY,
  GROUND_ACCEL,
  GROUND_DECEL,
  JUMP_BUFFER_TIME,
  JUMP_VEL,
  MAX_FALL_SPEED,
  PARRY_COOLDOWN,
  PARRY_WINDOW,
  PLAYER_H,
  PLAYER_SPEED,
  PLAYER_W,
  POGO_BOUNCE_VEL,
  WALL_JUMP_VX,
  WALL_JUMP_VY,
  WALL_SLIDE_MAX_FALL,
} from './constants.ts';
import { applyDamageToEnemy, type CombatHelpers } from './enemies.ts';
import { getTile, moveAabbInRoom } from './tilemap.ts';
import type { EnemyState, GameState, InputState, PlayerState } from './types.ts';

export function createPlayer(spawnX: number, spawnY: number): PlayerState {
  return {
    x: spawnX,
    y: spawnY,
    vx: 0,
    vy: 0,
    w: PLAYER_W,
    h: PLAYER_H,
    facing: 1,
    grounded: false,
    onPlatform: false,
    wallTouch: 0,
    jumpsLeft: 2,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    dropThroughTimer: 0,
    safeX: spawnX,
    safeY: spawnY,
    hp: BASE_MAX_HP,
    maxHp: BASE_MAX_HP,
    flasks: BASE_MAX_FLASKS,
    maxFlasks: BASE_MAX_FLASKS,
    soulShards: 0,
    action: 'idle',
    attackTimer: 0,
    attackCooldown: 0,
    attackCombo: 0,
    comboWindowTimer: 0,
    attackSwingId: 1,
    isPogoAttack: false,
    dodgeTimer: 0,
    dodgeCooldown: 0,
    parryTimer: 0,
    parryCooldown: 0,
    parrySuccessTimer: 0,
    invulnTimer: 0,
    hurtTimer: 0,
    healTimer: 0,
    runCycle: 0,
  };
}

export function spawnSlashVfx(
  state: GameState,
  x: number,
  y: number,
  facing: 1 | -1,
  combo: 0 | 1 | 2,
  isPogo: boolean
): void {
  const slot = state.slashes.find((s) => !s.active) ?? state.slashes[0];
  if (!slot) return;
  slot.active = true;
  slot.x = x;
  slot.y = y;
  slot.facing = facing;
  slot.combo = combo;
  slot.isPogo = isPogo;
  slot.maxLife = combo === 2 ? 0.20 : 0.15;
  slot.life = slot.maxLife;
  slot.color = state.relics.includes('ember_edge')
    ? '#FF8C42'
    : combo === 2
      ? '#FF5E7E'
      : '#FFE48F';
}

export function damagePlayer(
  state: GameState,
  amount: number,
  knockDir: number,
  attackParryable = false,
  attacker?: EnemyState,
  helpers?: CombatHelpers
): boolean {
  const p = state.player;
  if (state.phase !== 'playing') return false;

  // Timed Parry check for incoming melee attacks!
  if (attackParryable && p.parryTimer > 0) {
    p.parrySuccessTimer = 0.30;
    p.parryTimer = 0;
    p.parryCooldown = 0;
    p.invulnTimer = Math.max(p.invulnTimer, 0.45);
    state.parries++;
    state.hitstopTimer = Math.max(state.hitstopTimer, 0.085);
    state.camera.shake = Math.max(state.camera.shake, 0.32);
    state.camera.flash = Math.max(state.camera.flash, 0.40);
    state.events.push({ type: 'parry' });
    if (attacker && attacker.alive) {
      attacker.aiState = 'stagger';
      attacker.stateTimer = attacker.isBoss ? 1.05 : 1.45;
      attacker.vx = -knockDir * 5.5;
      attacker.hitFlashTimer = 0.22;
    }
    helpers?.spawnPopup(state, p.x, p.y + 1.95, 'PARRY!', true, '#6EF3FF');
    if (helpers) {
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        helpers.spawnParticle(
          state,
          p.x + p.facing * 0.45,
          p.y + 0.95,
          0.1,
          Math.cos(a) * 8,
          Math.sin(a) * 8,
          (Math.random() - 0.5) * 3,
          0.13,
          0.35,
          '#6EF3FF',
          0
        );
      }
    }
    return false;
  }

  // Dodge-roll / post-hit invulnerability frames
  if (p.invulnTimer > 0 || p.dodgeTimer > 0) return false;

  p.hp = Math.max(0, p.hp - amount);
  p.invulnTimer = 0.95;
  p.hurtTimer = 0.22;
  p.vx = knockDir * 7.2;
  p.vy = 5.4;
  state.hitstopTimer = Math.max(state.hitstopTimer, 0.055);
  state.camera.shake = Math.max(state.camera.shake, 0.35);
  state.events.push({ type: 'hurt' });
  helpers?.spawnPopup(state, p.x, p.y + 1.85, `-${amount}`, false, '#FF4D6D');

  if (p.hp <= 0) {
    state.phase = 'dead';
  }
  return true;
}

export function updatePlayer(
  state: GameState,
  input: InputState,
  dt: number,
  helpers: CombatHelpers
): void {
  const p = state.player;
  const room = state.room;
  const wasGrounded = p.grounded;

  // Tick cooldowns & timers
  p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
  p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
  p.dropThroughTimer = Math.max(0, p.dropThroughTimer - dt);
  p.attackTimer = Math.max(0, p.attackTimer - dt);
  p.attackCooldown = Math.max(0, p.attackCooldown - dt);
  p.comboWindowTimer = Math.max(0, p.comboWindowTimer - dt);
  p.dodgeTimer = Math.max(0, p.dodgeTimer - dt);
  p.dodgeCooldown = Math.max(0, p.dodgeCooldown - dt);
  p.parryTimer = Math.max(0, p.parryTimer - dt);
  p.parryCooldown = Math.max(0, p.parryCooldown - dt);
  p.parrySuccessTimer = Math.max(0, p.parrySuccessTimer - dt);
  p.invulnTimer = Math.max(0, p.invulnTimer - dt);
  p.hurtTimer = Math.max(0, p.hurtTimer - dt);
  p.healTimer = Math.max(0, p.healTimer - dt);

  if (p.comboWindowTimer <= 0 && p.attackTimer <= 0) {
    p.attackCombo = 0;
  }

  // Light Flask Healing (Q)
  if (input.healPressed && p.flasks > 0 && p.hp < p.maxHp && p.dodgeTimer <= 0 && p.hurtTimer <= 0) {
    p.flasks--;
    const healAmt = Math.min(3, p.maxHp - p.hp);
    p.hp += healAmt;
    p.healTimer = 0.35;
    state.events.push({ type: 'heal' });
    helpers.spawnPopup(state, p.x, p.y + 1.9, `+${healAmt} HP`, false, '#5CF2B8');
    for (let k = 0; k < 14; k++) {
      helpers.spawnParticle(
        state,
        p.x + (Math.random() - 0.5) * 0.8,
        p.y + Math.random() * 1.4,
        (Math.random() - 0.5) * 0.5,
        (Math.random() - 0.5) * 1.6,
        2.5 + Math.random() * 3.5,
        (Math.random() - 0.5) * 1.6,
        0.12,
        0.55,
        '#5CF2B8',
        -2
      );
    }
  }

  // Timed Parry / Deflect (K / RMB)
  if (input.parryPressed && p.parryCooldown <= 0 && p.dodgeTimer <= 0 && p.hurtTimer <= 0) {
    const windowMult = state.relics.includes('aegis_sigil') ? 1.4 : 1.0;
    p.parryTimer = PARRY_WINDOW * windowMult;
    p.parryCooldown = PARRY_COOLDOWN;
    p.vx *= 0.25;
  }

  // Dodge-Roll / Shadow Dash (Shift / L) — grants full i-frames!
  if (input.dodgePressed && p.dodgeCooldown <= 0 && p.hurtTimer <= 0) {
    if (input.moveX !== 0) p.facing = input.moveX > 0 ? 1 : -1;
    p.dodgeTimer = DODGE_DURATION;
    p.invulnTimer = Math.max(p.invulnTimer, DODGE_DURATION + 0.08);
    const cdMult = state.relics.includes('phantom_cloak') ? 0.65 : 1.0;
    p.dodgeCooldown = DODGE_COOLDOWN * cdMult;
    p.vx = p.facing * DODGE_SPEED;
    p.vy = Math.max(0, p.vy * 0.2);
    state.events.push({ type: 'dodge' });
    for (let k = 0; k < 10; k++) {
      helpers.spawnParticle(
        state,
        p.x,
        p.y + 0.4 + Math.random() * 0.9,
        (Math.random() - 0.5) * 0.4,
        -p.facing * (3 + Math.random() * 5),
        (Math.random() - 0.5) * 2.5,
        (Math.random() - 0.5) * 2,
        0.12,
        0.32,
        '#5CE6FF',
        0
      );
    }
    // Phantom Cloak relic unleashes a damaging shockwave when dashing past enemies!
    if (state.relics.includes('phantom_cloak')) {
      for (let i = 0; i < state.enemies.length; i++) {
        const e = state.enemies[i];
        if (!e.alive) continue;
        if (Math.abs(e.x - p.x) < 2.8 && Math.abs(e.y - p.y) < 1.8) {
          applyDamageToEnemy(state, e, 18, p.x, false, false, helpers, undefined, true);
        }
      }
    }
  }

  // 3-Hit Sword Combo + Downward Pogo-Slash (J / LMB)
  if (input.attackPressed && p.attackCooldown <= 0 && p.dodgeTimer <= 0 && p.hurtTimer <= 0) {
    if (input.moveX !== 0) p.facing = input.moveX > 0 ? 1 : -1;
    const isPogo = !p.grounded && input.downHeld;
    p.isPogoAttack = isPogo;
    p.attackTimer = ATTACK_DURATION;
    p.attackCooldown = ATTACK_COOLDOWN;
    p.comboWindowTimer = COMBO_WINDOW;
    p.attackSwingId++;

    const combo = isPogo ? 0 : p.attackCombo;
    // Controlled forward combat footwork step (never rockets into enemies!)
    if (p.grounded && !isPogo) {
      p.vx = p.facing * (combo === 2 ? 6.2 : 3.2);
    }
    spawnSlashVfx(
      state,
      p.x + (isPogo ? 0 : p.facing * 1.1),
      p.y + (isPogo ? -0.15 : 0.92),
      p.facing,
      combo,
      isPogo
    );
    state.events.push({ type: 'slash', combo });

    // Advance combo for next swing
    if (!isPogo) {
      p.attackCombo = ((p.attackCombo + 1) % 3) as 0 | 1 | 2;
    }

    // Immediate melee hit-check across enemies & spikes (for pogo!)
    const baseDmg = BASE_DAMAGE[combo];
    const isFinisher = !isPogo && combo === 2;
    let pogoBounced = false;

    for (let i = 0; i < state.enemies.length; i++) {
      const e = state.enemies[i];
      if (!e.alive) continue;
      let hit = false;
      if (isPogo) {
        hit = Math.abs(e.x - p.x) < 1.25 && e.y + e.h >= p.y - 1.55 && e.y <= p.y + 0.35;
      } else {
        const reach = isFinisher ? 2.45 : 2.1;
        const minX = p.facing > 0 ? p.x - 0.3 : p.x - reach;
        const maxX = p.facing > 0 ? p.x + reach : p.x + 0.3;
        hit = e.x + e.w * 0.5 >= minX && e.x - e.w * 0.5 <= maxX && e.y + e.h >= p.y - 0.2 && e.y <= p.y + p.h + 0.35;
      }
      if (hit) {
        const res = applyDamageToEnemy(
          state,
          e,
          baseDmg,
          p.x,
          isFinisher,
          isFinisher,
          helpers,
          p.attackSwingId
        );
        if (isPogo && res !== 'ignored' && !pogoBounced) {
          p.vy = POGO_BOUNCE_VEL;
          p.jumpsLeft = Math.max(1, p.jumpsLeft);
          pogoBounced = true;
        }
      }
    }

    // Pogo-bounce off iron spikes below player!
    if (isPogo && !pogoBounced) {
      const tx = Math.floor(p.x);
      const ty = Math.floor(p.y - 0.75);
      if (getTile(room, tx, ty) === 'spike' || getTile(room, tx, ty - 1) === 'spike') {
        p.vy = POGO_BOUNCE_VEL;
        p.jumpsLeft = Math.max(1, p.jumpsLeft);
        state.events.push({ type: 'parry' });
        for (let k = 0; k < 6; k++) {
          helpers.spawnParticle(
            state,
            p.x,
            p.y - 0.4,
            0,
            (Math.random() - 0.5) * 6,
            2 + Math.random() * 4,
            (Math.random() - 0.5) * 2,
            0.09,
            0.22,
            '#FFE08A'
          );
        }
      }
    }

    // Also deflect nearby enemy projectiles with well-timed sword slash!
    for (let i = 0; i < state.projectiles.length; i++) {
      const proj = state.projectiles[i];
      if (!proj.active || proj.fromPlayer) continue;
      if (Math.abs(proj.x - (p.x + p.facing * 1.1)) < 1.35 && Math.abs(proj.y - (p.y + 0.9)) < 1.15) {
        proj.fromPlayer = true;
        proj.vx = p.facing * Math.max(14, Math.abs(proj.vx) * 1.45);
        proj.vy = 0;
        proj.color = '#FFE08A';
        state.parries++;
        state.hitstopTimer = Math.max(state.hitstopTimer, 0.06);
        state.events.push({ type: 'parry' });
        helpers.spawnPopup(state, proj.x, proj.y + 0.5, 'DEFLECT!', true, '#FFE08A');
      }
    }
  }

  // Drop-Through One-Way Platforms (S + Space)
  if (input.jumpPressed && input.downHeld && p.grounded && p.onPlatform) {
    p.dropThroughTimer = 0.22;
    p.y -= 0.06;
    p.grounded = false;
    p.onPlatform = false;
    p.vy = -2.5;
  } else if (input.jumpPressed) {
    p.jumpBufferTimer = JUMP_BUFFER_TIME;
  }

  // Horizontal movement (paused during dodge-roll or hurt knockback)
  if (p.dodgeTimer > 0) {
    p.vx = p.facing * DODGE_SPEED;
  } else if (p.hurtTimer <= 0) {
    if (input.moveX !== 0 && p.attackTimer <= 0) {
      p.facing = input.moveX > 0 ? 1 : -1;
    }
    const targetVx = input.moveX * PLAYER_SPEED * (p.parryTimer > 0 ? 0.25 : 1.0);
    const accel = p.grounded
      ? input.moveX !== 0
        ? GROUND_ACCEL
        : GROUND_DECEL
      : input.moveX !== 0
        ? AIR_ACCEL
        : AIR_DECEL;
    const delta = targetVx - p.vx;
    const step = accel * dt;
    if (Math.abs(delta) <= step) p.vx = targetVx;
    else p.vx += Math.sign(delta) * step;
  }

  // Execute Buffered Jump: Ground/Coyote Jump -> Wall-Jump -> Air Double-Jump!
  if (p.jumpBufferTimer > 0 && p.dodgeTimer <= 0 && p.hurtTimer <= 0) {
    if (p.grounded || p.coyoteTimer > 0) {
      p.vy = JUMP_VEL;
      p.grounded = false;
      p.coyoteTimer = 0;
      p.jumpBufferTimer = 0;
      p.jumpsLeft = 1;
      state.events.push({ type: 'jump' });
      for (let k = 0; k < 6; k++) {
        helpers.spawnParticle(
          state,
          p.x + (Math.random() - 0.5) * 0.5,
          p.y + 0.05,
          (Math.random() - 0.5) * 0.3,
          (Math.random() - 0.5) * 3.5,
          0.6 + Math.random() * 1.8,
          (Math.random() - 0.5) * 1.5,
          0.11,
          0.26,
          '#D8C8B8',
          4
        );
      }
    } else if (p.wallTouch !== 0) {
      // Crisp Wall-Jump kicking away from wall!
      p.vx = -p.wallTouch * WALL_JUMP_VX;
      p.vy = WALL_JUMP_VY;
      p.facing = (-p.wallTouch) as 1 | -1;
      p.jumpBufferTimer = 0;
      p.jumpsLeft = 1;
      state.events.push({ type: 'jump' });
      for (let k = 0; k < 6; k++) {
        helpers.spawnParticle(
          state,
          p.x + p.wallTouch * 0.35,
          p.y + 0.8,
          0,
          -p.wallTouch * (2 + Math.random() * 3),
          1 + Math.random() * 3,
          (Math.random() - 0.5) * 1.5,
          0.10,
          0.24,
          '#E8D8C8'
        );
      }
    } else if (p.jumpsLeft > 0) {
      p.vy = DOUBLE_JUMP_VEL;
      p.jumpsLeft--;
      p.jumpBufferTimer = 0;
      state.events.push({ type: 'jump' });
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        helpers.spawnParticle(
          state,
          p.x + Math.cos(a) * 0.3,
          p.y + 0.1,
          Math.sin(a) * 0.3,
          Math.cos(a) * 2.5,
          0.4,
          Math.sin(a) * 2.5,
          0.10,
          0.28,
          '#FFE08A',
          0
        );
      }
    }
  }

  // Variable jump height (release Space early for short hop)
  if (!input.jumpHeld && p.vy > 5.5 && p.dodgeTimer <= 0) {
    p.vy *= 0.65;
  }

  // Gravity & Wall-Slide clamping
  if (p.dodgeTimer > 0) {
    p.vy = 0;
  } else {
    const grav = p.vy < 0 ? GRAVITY * FALL_GRAVITY_MULT : GRAVITY;
    p.vy = Math.max(MAX_FALL_SPEED, p.vy - grav * dt);
    if (!p.grounded && p.wallTouch !== 0 && p.vy < WALL_SLIDE_MAX_FALL && input.moveX === p.wallTouch) {
      p.vy = WALL_SLIDE_MAX_FALL;
    }
  }

  // AABB Tilemap Collision Sweep
  const move = moveAabbInRoom(room, p.x, p.y, p.vx, p.vy, p.w, p.h, dt, p.dropThroughTimer > 0);
  p.x = move.x;
  p.y = move.y;
  p.vx = move.vx;
  p.vy = move.vy;
  p.grounded = move.grounded;
  p.onPlatform = move.onPlatform;
  p.wallTouch = move.wallTouch;

  if (p.grounded) {
    p.coyoteTimer = COYOTE_TIME;
    p.jumpsLeft = 2;
    if (!wasGrounded) {
      state.events.push({ type: 'land' });
    }
    if (!move.hitSpike && !p.onPlatform) {
      p.safeX = p.x;
      p.safeY = p.y;
    }
  }

  // Spike pit damage & safe ledge rescue
  if (move.hitSpike) {
    const hurt = damagePlayer(state, 1, -p.facing, false, undefined, helpers);
    if (hurt && state.phase === 'playing') {
      p.x = p.safeX;
      p.y = p.safeY + 0.15;
      p.vx = 0;
      p.vy = 3.0;
    }
  }

  // Run cycle & high-level animation state
  if (p.grounded && Math.abs(p.vx) > 0.6) {
    p.runCycle += Math.abs(p.vx) * dt * 1.45;
  }

  if (p.hurtTimer > 0) p.action = 'hurt';
  else if (p.dodgeTimer > 0) p.action = 'dodge';
  else if (p.parryTimer > 0 || p.parrySuccessTimer > 0) p.action = 'parry';
  else if (p.attackTimer > 0) p.action = p.isPogoAttack ? 'pogo' : 'attack';
  else if (p.healTimer > 0) p.action = 'heal';
  else if (!p.grounded) {
    p.action = p.wallTouch !== 0 && p.vy < 0 ? 'wallSlide' : p.vy > 0.5 ? 'jump' : 'fall';
  } else {
    p.action = Math.abs(p.vx) > 0.5 ? 'run' : 'idle';
  }
}
