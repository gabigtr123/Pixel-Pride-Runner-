import assert from 'node:assert/strict';
import test from 'node:test';
import { GROUND_Y } from './constants';
import { createInitialState, startNewRun, stepSimulation } from './engine';
import {
  applyPlayerSpringImpulse,
  consumePhysicsSubsteps,
  spawnDebris,
  stepDebrisPhysics,
  stepPlayerBodyDynamics,
} from './physics';
import { stepWeatherEngine } from './weatherEngine';
import { mapWmoCodeToWeather } from './weather';

const IDLE_INPUT = {
  jumpHeld: false,
  jumpJustPressed: false,
  jumpJustReleased: false,
  duckHeld: false,
  duckJustPressed: false,
  dashJustPressed: false,
};

test('v7.0 Physics Engine: fixed-timestep substeps maintain 60Hz vs 120Hz determinism', () => {
  const s60 = startNewRun(createInitialState(0, 'title', 'stride'));
  const s120 = startNewRun(createInitialState(0, 'title', 'stride'));

  const jumpInput = { ...IDLE_INPUT, jumpHeld: true, jumpJustPressed: true };
  stepSimulation(s60, 1 / 60, jumpInput, () => 0.5, { targetRegime: 'clear', physicsEnabled: false });
  stepSimulation(s120, 1 / 120, jumpInput, () => 0.5, { targetRegime: 'clear', physicsEnabled: false });
  stepSimulation(s120, 1 / 120, { ...IDLE_INPUT, jumpHeld: true }, () => 0.5, { targetRegime: 'clear', physicsEnabled: false });

  for (let i = 0; i < 29; i++) {
    stepSimulation(s60, 1 / 60, IDLE_INPUT, () => 0.5, { targetRegime: 'clear', physicsEnabled: false });
    stepSimulation(s120, 1 / 120, IDLE_INPUT, () => 0.5, { targetRegime: 'clear', physicsEnabled: false });
    stepSimulation(s120, 1 / 120, IDLE_INPUT, () => 0.5, { targetRegime: 'clear', physicsEnabled: false });
  }

  assert.ok(
    Math.abs(s60.player.y - s120.player.y) < 1.5,
    `Expected 60Hz (${s60.player.y}) and 120Hz (${s120.player.y}) jump arcs to stay within 1.5px`,
  );
  assert.ok(consumePhysicsSubsteps(s60, 1 / 60).length >= 1);
});

test('v7.0 Physics Engine: spring-damper squash/stretch, Verlet cloth, and bouncing debris', () => {
  const state = startNewRun(createInitialState(0, 'title', 'stride'));
  applyPlayerSpringImpulse(state.player, 2.5, -2.5, 0.5);
  for (let i = 0; i < 60; i++) {
    stepPlayerBodyDynamics(state, 1 / 60);
  }
  assert.ok(Math.abs(state.player.scaleX - 1) < 0.08, 'Spring scaleX should settle near 1.0');
  assert.ok(Math.abs(state.player.scaleY - 1) < 0.08, 'Spring scaleY should settle near 1.0');
  assert.equal(state.player.cloth.length, 5, 'Verlet cloth should maintain 5 nodes');
  assert.ok(
    state.player.cloth[4].x < state.player.cloth[0].x,
    'Verlet cloth tail should trail behind the running hero',
  );

  spawnDebris(state, 100, GROUND_Y - 12, 4, ['#FFE05C'], 'shard', 60, 90, 0.5, () => 0.5);
  const activeBefore = state.debris.filter((d) => d.active).length;
  assert.equal(activeBefore, 4);
  for (let i = 0; i < 30; i++) {
    stepDebrisPhysics(state, 1 / 60);
  }
  const anyBelowGround = state.debris.some((d) => d.active && d.y > GROUND_Y);
  assert.equal(anyBelowGround, false, 'Debris should bounce off GROUND_Y and never clip beneath');
});

test('v7.0 Weather Engine: rain puddle hydroplane boost, storm lightning strike, heat updraft, and visual-only mode', () => {
  const state = startNewRun(createInitialState(0, 'title', 'stride'));
  // 1. Rain Puddle Hydroplane
  state.weather.current = 'rain';
  state.weather.target = 'rain';
  state.weather.intensity = 0.9;
  state.weather.wetness = 0.9;
  state.weather.puddlesAndPatches.push({
    id: 9001,
    kind: 'puddle',
    x: state.player.x - 10,
    width: 60,
    splashTimer: 0,
  });
  state.player.onGround = true;
  state.player.isDucking = true;

  let textSeen = '';
  stepWeatherEngine(
    state,
    1 / 60,
    2,
    { targetRegime: 'rain', physicsEnabled: true },
    {
      onLightningHitPlayer: () => {},
      onLightningStrikeHazard: () => {},
      onFloatingText: (_x, _y, txt) => {
        textSeen = txt;
      },
    },
    () => 0.5,
  );
  assert.equal(textSeen, 'HYDROPLANE!');
  assert.ok(state.player.vxImpulse > 0, 'Sliding through puddle should grant horizontal hydroplane impulse');
  assert.ok(state.weather.hydroplaneTimer > 0);

  // 2. Storm Lightning Strike resolution
  let hitPlayer = false;
  let struckHazard = false;
  state.weather.current = 'storm';
  state.weather.target = 'storm';
  state.weather.lightningStrikes.push({
    id: 9002,
    x: state.player.x + state.player.width * 0.5,
    telegraphTimer: 0.01,
    strikeTimer: 0.25,
    active: false,
    resolved: false,
    seed: 42,
  });
  stepWeatherEngine(
    state,
    0.02,
    0,
    { targetRegime: 'storm', physicsEnabled: true },
    {
      onLightningHitPlayer: () => {
        hitPlayer = true;
      },
      onLightningStrikeHazard: () => {
        struckHazard = true;
      },
      onFloatingText: () => {},
    },
    () => 0.5,
  );
  assert.equal(hitPlayer, true, 'Player inside active lightning strike column should be hit');
  assert.equal(struckHazard, true, 'Lightning should trigger hazard zap callback');
  assert.ok(state.weather.lightningFlash > 0.5);

  // 3. Heat Thermal Updraft lift
  state.player.onGround = false;
  state.player.y = GROUND_Y - 40;
  state.player.vy = 20;
  state.weather.thermals.push({
    id: 9003,
    x: state.player.x - 5,
    width: 40,
    height: 120,
    phase: 0,
  });
  const heatStep = stepWeatherEngine(
    state,
    0.05,
    0,
    { targetRegime: 'heat', physicsEnabled: true },
    {
      onLightningHitPlayer: () => {},
      onLightningStrikeHazard: () => {},
      onFloatingText: () => {},
    },
    () => 0.5,
  );
  assert.equal(heatStep.inThermalUpdraft, true);
  assert.ok(state.player.vy < 20, 'Thermal updraft should lift airborne player');

  // 4. WMO heat mapping
  assert.equal(mapWmoCodeToWeather(0, 36), 'heat');
  assert.equal(mapWmoCodeToWeather(0, 22), 'clear');
});
