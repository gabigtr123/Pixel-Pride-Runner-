import assert from 'node:assert/strict';
import test from 'node:test';
import { FIXED_DT } from './constants.ts';
import { applyDamageToEnemy, spawnProjectile } from './enemies.ts';
import {
  createNewGame,
  getHudSnapshot,
  purchaseRelic,
  respawnAtCheckpoint,
  stepGame,
  transitionToRoom,
} from './gameState.ts';
import type { InputState } from './types.ts';
import { getParsedRoom, ROOM_ORDER } from '../world/citadelRooms.ts';

const IDLE: InputState = {
  moveX: 0,
  downHeld: false,
  jumpHeld: false,
  jumpPressed: false,
  attackPressed: false,
  dodgePressed: false,
  parryPressed: false,
  healPressed: false,
  interactPressed: false,
};

test('all 6 handcrafted Citadel rooms parse cleanly with valid exits, spawns, shrine, and boss', () => {
  assert.equal(ROOM_ORDER.length, 6);
  for (const id of ROOM_ORDER) {
    const room = getParsedRoom(id);
    assert.ok(room.width >= 24 && room.height >= 12, `${id} dimensions valid`);
    assert.ok(room.exits.length >= 1, `${id} has at least one exit`);
  }
  const shrineRoom = getParsedRoom('shrine');
  assert.ok(shrineRoom.shrine, 'shrine room must contain a Sanctuary Shrine');
  const throneRoom = getParsedRoom('throne');
  assert.ok(
    throneRoom.enemySpawns.some((e) => e.kind === 'sunking'),
    'throne room must contain The Sun-King Warden boss'
  );
});

test('AABB tilemap physics: tight run/stop, jump, double-jump, wall-slide, and wall-jump', () => {
  const g = createNewGame('playing');
  g.enemies = [];
  // Settle on floor
  for (let i = 0; i < 15; i++) stepGame(g, IDLE, FIXED_DT);
  assert.equal(g.player.grounded, true);

  // Run right and stop cleanly
  const x0 = g.player.x;
  for (let i = 0; i < 20; i++) stepGame(g, { ...IDLE, moveX: 1 }, FIXED_DT);
  assert.ok(g.player.x > x0 + 1.5, 'holding right must move hero');
  for (let i = 0; i < 20; i++) stepGame(g, IDLE, FIXED_DT);
  assert.equal(g.player.vx, 0, 'releasing movement must stop hero cleanly');

  // Jump + Double Jump
  const y0 = g.player.y;
  stepGame(g, { ...IDLE, jumpHeld: true, jumpPressed: true }, FIXED_DT);
  for (let i = 0; i < 12; i++) stepGame(g, { ...IDLE, jumpHeld: true }, FIXED_DT);
  assert.ok(g.player.y > y0 + 1.2, 'jump must gain altitude');
  stepGame(g, { ...IDLE, jumpHeld: true, jumpPressed: true }, FIXED_DT);
  assert.ok(g.player.vy > 10.0, 'double jump must boost upward velocity');

  // Wall-Jump off left wall of Outer Ramparts (x=1 is solid wall)
  g.player.x = 1.4;
  g.player.y = 5.0;
  g.player.vx = -3.0;
  g.player.vy = -2.0;
  g.player.grounded = false;
  stepGame(g, { ...IDLE, moveX: -1 }, FIXED_DT);
  assert.equal(g.player.wallTouch, -1, 'touching left stone wall must register wallTouch = -1');
  stepGame(g, { ...IDLE, jumpHeld: true, jumpPressed: true }, FIXED_DT);
  assert.ok(g.player.vx > 6.0 && g.player.vy > 10.0, 'wall-jump must kick away from wall and upward');
});

test('one-way platform drop-through with S + Space', () => {
  const g = createNewGame('playing');
  // Place hero on top of ramparts one-way platform (row 10 from top = wy 5, x=6)
  g.player.x = 6.5;
  g.player.y = 6.0;
  g.player.vx = 0;
  g.player.vy = -1;
  for (let i = 0; i < 10; i++) stepGame(g, IDLE, FIXED_DT);
  assert.equal(g.player.grounded, true);
  assert.equal(g.player.onPlatform, true, 'standing on = bridge must set onPlatform');

  const platY = g.player.y;
  stepGame(g, { ...IDLE, downHeld: true, jumpPressed: true, jumpHeld: true }, FIXED_DT);
  for (let i = 0; i < 12; i++) stepGame(g, { ...IDLE, downHeld: true }, FIXED_DT);
  assert.ok(g.player.y < platY - 0.5, 'S + Space must drop cleanly through one-way platform');
});

test('3-hit combo, Shielded Brute frontal block vs backstab crit, and dodge i-frames', () => {
  const g = createNewGame('playing');
  transitionToRoom(g, 'courtyard');
  const brute = g.enemies.find((e) => e.kind === 'brute')!;
  assert.ok(brute, 'courtyard must have a Shielded Brute');

  // Position player in front of Brute facing Brute (Brute faces left toward player)
  brute.facing = -1;
  brute.aiState = 'chase';
  g.player.x = brute.x - 1.5;
  g.player.y = brute.y;
  g.player.facing = 1;
  const hpBefore = brute.hp;
  stepGame(g, { ...IDLE, attackPressed: true }, FIXED_DT);
  assert.equal(brute.hp, hpBefore, 'frontal slash against Shielded Brute must be blocked');

  // Dodge-roll through Brute with i-frames -> zero HP lost!
  const playerHpBefore = g.player.hp;
  stepGame(g, { ...IDLE, moveX: 1, dodgePressed: true }, FIXED_DT);
  for (let i = 0; i < 14; i++) stepGame(g, { ...IDLE, moveX: 1 }, FIXED_DT);
  assert.equal(g.player.hp, playerHpBefore, 'dodge-roll i-frames must prevent contact damage');

  // Backstab from behind Brute deals 1.5x crit damage!
  g.player.x = brute.x + 1.5;
  g.player.y = brute.y;
  g.player.facing = -1;
  g.player.attackCooldown = 0;
  g.player.dodgeTimer = 0;
  brute.facing = -1;
  stepGame(g, { ...IDLE, attackPressed: true }, FIXED_DT);
  assert.ok(brute.hp < hpBefore, 'backstab from behind Shielded Brute must pierce shield and deal crit damage');
});

test('timed parry deflects enemy projectile and increments parry counter', () => {
  const g = createNewGame('playing');
  g.enemies = [];
  spawnProjectile(g, g.player.x + 0.5, g.player.y + 0.9, -12, 0, false, 1, '#FF4D6D');
  const proj = g.projectiles.find((p) => p.active)!;

  stepGame(g, { ...IDLE, parryPressed: true }, FIXED_DT);
  assert.equal(proj.fromPlayer, true, 'timed parry must reflect enemy projectile');
  assert.ok(proj.vx > 0, 'reflected projectile must reverse direction');
  assert.equal(g.parries, 1);
});

test('Sanctuary Shrine checkpoint, Relic forging, and checkpoint respawn', () => {
  const g = createNewGame('playing');
  transitionToRoom(g, 'shrine');
  const shrine = g.room.shrine!;
  g.player.x = shrine.x;
  g.player.y = shrine.y;
  g.player.hp = 2;
  g.player.flasks = 0;
  g.player.soulShards = 100;

  stepGame(g, { ...IDLE, interactPressed: true }, FIXED_DT);
  assert.equal(g.phase, 'shrine', 'interacting at Sanctuary Shrine opens Relic Altar');
  assert.equal(g.player.hp, g.player.maxHp, 'resting at Shrine restores full HP');
  assert.equal(g.player.flasks, g.player.maxFlasks, 'resting at Shrine refills Light Flasks');
  assert.equal(g.checkpointRoomId, 'shrine');

  const bought = purchaseRelic(g, 'aegis_sigil');
  assert.equal(bought, true);
  assert.equal(g.player.maxHp, 8, 'Aegis Sigil must grant +2 Max HP');

  // Simulate death and checkpoint respawn
  g.phase = 'dead';
  g.player.hp = 0;
  respawnAtCheckpoint(g);
  assert.equal(g.phase, 'playing');
  assert.equal(g.roomId, 'shrine');
  assert.equal(g.player.hp, 8);
});

test('Throne of the Sun-King 2-phase Boss enrages at <=50% HP and triggers Victory on defeat', () => {
  const g = createNewGame('playing');
  transitionToRoom(g, 'throne');
  const boss = g.enemies.find((e) => e.isBoss)!;
  assert.ok(boss);
  assert.equal(getHudSnapshot(g).activeBoss?.name, 'THE SUN-KING WARDEN');
  assert.equal(getHudSnapshot(g).activeBoss?.phase2, false);

  const dummyHelpers = {
    spawnParticle() {},
    spawnPopup() {},
    damagePlayer: () => false,
  };
  applyDamageToEnemy(g, boss, 200, boss.x - 1, false, false, dummyHelpers, 100);
  assert.equal(boss.phase2, true, 'Sun-King Warden must enter Phase 2 at <= 50% HP');
  assert.equal(getHudSnapshot(g).activeBoss?.phase2, true);

  applyDamageToEnemy(g, boss, 500, boss.x - 1, true, true, dummyHelpers, 101);
  assert.equal(boss.alive, false);
  assert.equal(g.bossDefeated, true);

  // Step through boss death animation -> victory!
  for (let i = 0; i < 120; i++) stepGame(g, IDLE, FIXED_DT);
  assert.equal(g.phase, 'victory', 'defeating The Sun-King Warden must trigger Citadel Victory');
});
