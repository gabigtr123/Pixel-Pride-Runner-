import {
  BIOMES,
  GROUND_Y,
  VIRTUAL_WIDTH,
  WEATHER_HYDROPLANE_BOOST,
  WEATHER_LIGHTNING_RADIUS,
  WEATHER_LIGHTNING_STRIKE_DURATION,
  WEATHER_LIGHTNING_TELEGRAPH,
  WEATHER_THERMAL_LIFT,
  WEATHER_THERMAL_MAX_UP_VY,
  WEATHER_TRANSITION_RATE,
} from './constants';
import { applyPlayerSpringImpulse, spawnDebris } from './physics';
import { expSmooth } from './scientificPhysics';
import type { GameState, WeatherRegime, WeatherRuntimeState } from './types';

export interface WeatherStepContext {
  targetRegime: WeatherRegime;
  physicsEnabled: boolean;
  liveWindKmh?: number | null;
  livePrecipMm?: number | null;
}

export function createInitialWeatherState(
  initialRegime: WeatherRegime = 'clear',
  physicsEnabled = true,
): WeatherRuntimeState {
  return {
    current: initialRegime,
    target: initialRegime,
    intensity: initialRegime === 'clear' ? 0 : 0.75,
    physicsEnabled,
    windVx: 0,
    targetWindVx: 0,
    gustTimer: 0,
    wetness: initialRegime === 'rain' || initialRegime === 'storm' ? 0.65 : 0,
    snowAccumulation: initialRegime === 'snow' ? 0.7 : 0,
    fogDensity: initialRegime === 'fog' ? 0.7 : 0,
    heatShimmer: initialRegime === 'heat' ? 0.7 : 0,
    lightningFlash: 0,
    lightningCooldown: 4.5,
    patchCooldown: 2.2,
    thermalCooldown: 3.0,
    hydroplaneTimer: 0,
    liveWindKmh: null,
    livePrecipMm: null,
    puddlesAndPatches: [],
    lightningStrikes: [],
    thermals: [],
  };
}

/**
 * Resolves the natural biome weather regime when no manual/live override is active.
 */
export function resolveBiomeWeatherRegime(
  state: Pick<GameState, 'zoneIndex' | 'christmasTheme' | 'visualTheme'>,
): WeatherRegime {
  if (state.visualTheme === 'plastic') return 'clear';
  if (state.christmasTheme || state.visualTheme === 'christmas' || state.visualTheme === 'winter') {
    return 'snow';
  }
  if (state.visualTheme === 'neon') return 'rain';
  const z = ((Math.floor(state.zoneIndex) % BIOMES.length) + BIOMES.length) % BIOMES.length;
  const biome = BIOMES[z];
  if (!biome) return 'clear';
  if (biome.weather === 'snow') return 'snow';
  if (biome.weather === 'embers') return 'heat';
  if (z === 2) return 'fog'; // Starlight Citadel mist
  if (z === 6) return 'rain'; // Cyber Neon Skyway rain
  if (z === 9) return 'storm'; // Astral Citadel storm
  return 'clear';
}

/**
 * Computes the active wind-speed multiplier from the current weather wind vector
 * (used prior to scrollDx integration so weather entities scroll in exact lockstep with terrain).
 */
export function getWeatherWindSpeedMult(
  state: Pick<GameState, 'weather' | 'windActiveTimer'>,
  physicsEnabled: boolean,
): number {
  if (physicsEnabled && state.windActiveTimer <= 0 && Math.abs(state.weather.windVx) > 22) {
    return Math.max(0.91, Math.min(1.09, 1 + state.weather.windVx * 0.0011));
  }
  return 1;
}

export interface WeatherStepCallbacks {
  onLightningHitPlayer: () => void;
  onLightningStrikeHazard: (strikeX: number, radius: number) => void;
  onFloatingText: (x: number, y: number, text: string, color: string) => void;
}

/**
 * Advances the v7.0 Dynamic Weather Engine:
 * - Smoothly ramps weather transitions and surface wetness / snow / fog / heat via exact expSmooth
 * - Drives live/procedural wind gusts
 * - Spawns & scrolls puddles (hydroplane boost), ice patches, snowdrifts, thermal updrafts,
 *   and telegraphed storm lightning strikes
 */
export function stepWeatherEngine(
  state: GameState,
  dt: number,
  scrollDx: number,
  ctx: WeatherStepContext,
  callbacks: WeatherStepCallbacks,
  rng: () => number = Math.random,
): { inThermalUpdraft: boolean; windSpeedMult: number } {
  const w = state.weather;
  const p = state.player;
  w.physicsEnabled = ctx.physicsEnabled;
  if (ctx.liveWindKmh !== undefined) {
    w.liveWindKmh = ctx.liveWindKmh;
  }
  if (ctx.livePrecipMm !== undefined) {
    w.livePrecipMm = ctx.livePrecipMm;
  }

  // 1. Smoothly transition between weather regimes
  if (ctx.targetRegime !== w.target) {
    w.target = ctx.targetRegime;
  }
  if (w.current !== w.target) {
    w.intensity = Math.max(0, w.intensity - WEATHER_TRANSITION_RATE * 1.4 * dt);
    if (w.intensity <= 0.02) {
      w.current = w.target;
      w.intensity = w.target === 'clear' ? 0 : 0.04;
    }
  } else {
    const desiredIntensity =
      w.current === 'clear'
        ? 0
        : w.livePrecipMm !== null && (w.current === 'rain' || w.current === 'storm' || w.current === 'snow')
          ? Math.max(0.45, Math.min(1, 0.55 + w.livePrecipMm * 0.12))
          : 0.9;
    const step = WEATHER_TRANSITION_RATE * dt;
    if (w.intensity < desiredIntensity) {
      w.intensity = Math.min(desiredIntensity, w.intensity + step);
    } else if (w.intensity > desiredIntensity) {
      w.intensity = Math.max(desiredIntensity, w.intensity - step);
    }
  }

  // 2. Smoothly accumulate/evaporate environmental surfaces (exact exponential relaxation)
  const targetWet = w.current === 'rain' || w.current === 'storm' ? w.intensity : 0;
  const targetSnow = w.current === 'snow' ? w.intensity : 0;
  const targetFog = w.current === 'fog' ? w.intensity : 0;
  const targetHeat = w.current === 'heat' ? w.intensity : 0;
  w.wetness = expSmooth(w.wetness, targetWet, 0.625, dt);
  w.snowAccumulation = expSmooth(w.snowAccumulation, targetSnow, 0.625, dt);
  w.fogDensity = expSmooth(w.fogDensity, targetFog, 0.625, dt);
  w.heatShimmer = expSmooth(w.heatShimmer, targetHeat, 0.625, dt);
  w.lightningFlash = Math.max(0, w.lightningFlash - dt * 3.4);
  w.hydroplaneTimer = Math.max(0, w.hydroplaneTimer - dt);

  // 3. Wind vector physics (combines World 8 gusts, Storm gusts, and live Open-Meteo wind speed)
  let baseWind = 0;
  if (state.windActiveTimer > 0 && state.windDirection !== 0) {
    baseWind = state.windDirection * 78;
  } else if (w.current === 'storm') {
    w.gustTimer -= dt;
    if (w.gustTimer <= 0) {
      w.gustTimer = 3.2 + rng() * 2.6;
      const dir = rng() < 0.55 ? -1 : 1;
      const liveScale = w.liveWindKmh !== null ? Math.max(0.6, Math.min(1.6, w.liveWindKmh / 28)) : 1;
      w.targetWindVx = dir * (48 + rng() * 34) * liveScale;
    }
    baseWind = w.targetWindVx * w.intensity;
  } else if (w.current === 'snow' || w.current === 'rain') {
    const liveScale = w.liveWindKmh !== null ? Math.min(1.5, w.liveWindKmh / 25) : 0.6;
    baseWind = -26 * liveScale * w.intensity;
  }
  w.windVx = expSmooth(w.windVx, baseWind, 3.2, dt);

  // Compute subtle weather wind speed multiplier (only when physicsEnabled & outside World 8 gust)
  const windSpeedMult = getWeatherWindSpeedMult(state, w.physicsEnabled);

  // Only spawn interactive stage hazards during active playing phase
  if (state.phase !== 'playing') {
    return { inThermalUpdraft: false, windSpeedMult: 1 };
  }

  // 4. Surface patches: Puddles (Rain/Storm) & Ice/Snowdrifts (Snow)
  if (w.physicsEnabled && (w.wetness > 0.35 || w.snowAccumulation > 0.35)) {
    w.patchCooldown -= dt;
    if (w.patchCooldown <= 0) {
      w.patchCooldown = 2.6 + rng() * 2.4;
      const kind =
        w.snowAccumulation > w.wetness
          ? rng() < 0.58
            ? 'ice'
            : 'snowdrift'
          : 'puddle';
      w.puddlesAndPatches.push({
        id: state.nextEntityId++,
        kind,
        x: VIRTUAL_WIDTH + 24,
        width: 44 + rng() * 36,
        splashTimer: 0,
      });
    }
  }

  const pxCenter = p.x + p.width * 0.5;
  for (let i = w.puddlesAndPatches.length - 1; i >= 0; i--) {
    const patch = w.puddlesAndPatches[i];
    patch.x -= scrollDx;
    patch.splashTimer = Math.max(0, patch.splashTimer - dt);
    if (patch.x + patch.width < -24) {
      w.puddlesAndPatches.splice(i, 1);
      continue;
    }

    // Hydroplane boost when sliding through a puddle!
    if (
      w.physicsEnabled &&
      patch.kind === 'puddle' &&
      p.onGround &&
      !p.onPlatform &&
      pxCenter >= patch.x &&
      pxCenter <= patch.x + patch.width
    ) {
      if (p.isDucking && patch.splashTimer <= 0) {
        patch.splashTimer = 0.55;
        w.hydroplaneTimer = 0.65;
        p.vxImpulse = Math.max(p.vxImpulse, WEATHER_HYDROPLANE_BOOST);
        applyPlayerSpringImpulse(p, 1.8, -1.6, -0.6);
        spawnDebris(state, p.x + 8, GROUND_Y - 2, 7, ['#88E8FF', '#D8F8FF', '#48B8F0'], 'droplet', 55, 130, 0.25, rng);
        state.audioQueue.push({ type: 'splash' });
        callbacks.onFloatingText(p.x + 12, p.y - p.height - 10, 'HYDROPLANE!', '#78F0FF');
      } else if (patch.splashTimer <= 0 && rng() < 0.22) {
        patch.splashTimer = 0.14;
        spawnDebris(state, p.x + 6, GROUND_Y - 1, 2, ['#A8ECFF', '#FFFFFF'], 'droplet', 30, 75, 0.2, rng);
      }
    }
  }

  // 5. Storm Telegraphed Lightning Strikes
  if (w.physicsEnabled && w.current === 'storm' && w.intensity > 0.45 && state.runTime > 4) {
    w.lightningCooldown -= dt;
    if (w.lightningCooldown <= 0) {
      w.lightningCooldown = 5.4 + rng() * 3.8;
      // Place telegraph comfortably ahead of the player so they can react by jumping/dashing/timing
      const strikeX = Math.min(VIRTUAL_WIDTH - 40, p.x + 150 + rng() * 115);
      w.lightningStrikes.push({
        id: state.nextEntityId++,
        x: strikeX,
        telegraphTimer: WEATHER_LIGHTNING_TELEGRAPH,
        strikeTimer: WEATHER_LIGHTNING_STRIKE_DURATION,
        active: false,
        resolved: false,
        seed: Math.floor(rng() * 10000),
      });
    }
  }

  for (let i = w.lightningStrikes.length - 1; i >= 0; i--) {
    const bolt = w.lightningStrikes[i];
    bolt.x -= scrollDx * 0.42; // drifts slightly with world so player runs into/past the target zone
    if (!bolt.active) {
      bolt.telegraphTimer -= dt;
      if (bolt.telegraphTimer <= 0) {
        bolt.active = true;
        w.lightningFlash = 0.92;
        state.shakeTrauma = Math.min(1, state.shakeTrauma + 0.5);
        state.audioQueue.push({ type: 'thunder' });
        spawnDebris(state, bolt.x, GROUND_Y - 4, 10, ['#FFF8A8', '#78F0FF', '#FFFFFF'], 'spark', 80, 195, 0.55, rng);

        if (w.physicsEnabled && !bolt.resolved) {
          bolt.resolved = true;
          // Lightning can also zap nearby hazards!
          callbacks.onLightningStrikeHazard(bolt.x, WEATHER_LIGHTNING_RADIUS * 1.45);
          // Check player hit (player can dodge by jumping high or being outside strike column)
          if (Math.abs(pxCenter - bolt.x) <= WEATHER_LIGHTNING_RADIUS && p.y > GROUND_Y - 95) {
            callbacks.onLightningHitPlayer();
          }
        }
      }
    } else {
      bolt.strikeTimer -= dt;
      if (bolt.strikeTimer <= 0) {
        w.lightningStrikes.splice(i, 1);
      }
    }
  }

  // 6. Heat / Volcanic Thermal Updrafts
  if (w.physicsEnabled && w.current === 'heat' && w.intensity > 0.35) {
    w.thermalCooldown -= dt;
    if (w.thermalCooldown <= 0) {
      w.thermalCooldown = 3.8 + rng() * 2.8;
      w.thermals.push({
        id: state.nextEntityId++,
        x: VIRTUAL_WIDTH + 24,
        width: 34,
        height: 124,
        phase: rng() * Math.PI * 2,
      });
    }
  }

  let inThermalUpdraft = false;
  for (let i = w.thermals.length - 1; i >= 0; i--) {
    const t = w.thermals[i];
    t.x -= scrollDx;
    t.phase += dt * 5.2;
    if (t.x + t.width < -24) {
      w.thermals.splice(i, 1);
      continue;
    }
    if (
      w.physicsEnabled &&
      !p.onGround &&
      pxCenter >= t.x &&
      pxCenter <= t.x + t.width &&
      p.y >= GROUND_Y - t.height &&
      p.y <= GROUND_Y
    ) {
      inThermalUpdraft = true;
    }
  }

  // Apply gentle thermal updraft lift if airborne inside a thermal column
  if (inThermalUpdraft && p.dashTimer <= 0) {
    p.vy = Math.max(WEATHER_THERMAL_MAX_UP_VY, p.vy - WEATHER_THERMAL_LIFT * dt);
  }

  return { inThermalUpdraft, windSpeedMult };
}
