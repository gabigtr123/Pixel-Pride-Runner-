import {
  BIOMES,
  DISTANCE_PER_ZONE,
  VIRTUAL_HEIGHT,
  VIRTUAL_WIDTH,
} from './constants';
import {
  drawForegroundSilhouettes,
  drawIllustratedBackdrop,
} from './render/backdropRenderer';
import {
  drawGhostAndFlag,
  drawIllustratedBossAndProjectiles,
  drawIllustratedGeysers,
  drawIllustratedGround,
  drawIllustratedHazards,
  drawIllustratedPet,
  drawIllustratedPickups,
  drawIllustratedPlatforms,
  drawIllustratedPlayer,
  drawParticlesDebrisAndPopups,
} from './render/illustratedEntities';
import {
  drawContactShadows,
  drawDynamicLightingPass,
  drawScreenPostEffects,
  drawSunbeamsAndAtmosphere,
  drawWetGroundReflections,
} from './render/lightingRenderer';
import { drawWeatherEffects } from './render/weatherRenderer';
import type {
  BiomePalette,
  GameState,
  OrientationMode,
  RenderViewport,
} from './types';
import {
  CHRISTMAS_BIOME_PALETTE,
  NEON_BIOME_PALETTE,
  WINTER_BIOME_PALETTE,
  type WeatherCondition,
} from './weather';

export interface RenderEnvironment {
  winterTheme?: boolean;
  christmasTheme?: boolean;
  neonTheme?: boolean;
  weatherOverride?: WeatherCondition | null;
  nightFactor?: number;
}

export function getRenderViewport(
  mode: OrientationMode,
  screenWidth?: number,
  screenHeight?: number,
): RenderViewport {
  const hasScreen =
    typeof screenWidth === 'number' &&
    typeof screenHeight === 'number' &&
    screenWidth > 0 &&
    screenHeight > 0;
  if (mode === 'portrait') {
    const width = 300;
    const height = hasScreen
      ? Math.max(420, Math.min(680, Math.round(width * (screenHeight / screenWidth))))
      : 520;
    const worldOffsetY = Math.max(88, Math.min(180, Math.round((height - 270) * 0.48)));
    return {
      mode: 'portrait',
      width,
      height,
      cameraX: 36,
      worldOffsetY,
    };
  }
  const height = VIRTUAL_HEIGHT;
  const width = hasScreen
    ? Math.max(360, Math.min(600, Math.round(height * (screenWidth / screenHeight))))
    : VIRTUAL_WIDTH;
  return {
    mode: 'landscape',
    width,
    height,
    cameraX: 0,
    worldOffsetY: 0,
  };
}

function parseRgb(color: string): [number, number, number] {
  const clean = color.replace('#', '');
  if (clean.length !== 6) return [128, 128, 128];
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function lerpColor(a: string, b: string, t: number): string {
  const [ar, ag, ab] = parseRgb(a);
  const [br, bg, bb] = parseRgb(b);
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${bl.toString(16).padStart(2, '0')}`;
}

function getBlendedBiome(state: GameState): BiomePalette {
  const current = BIOMES[state.zoneIndex % BIOMES.length];
  const next = BIOMES[(state.zoneIndex + 1) % BIOMES.length];
  const zoneProgress = (state.distance % DISTANCE_PER_ZONE) / DISTANCE_PER_ZONE;
  const blendStart = 0.85;
  if (zoneProgress <= blendStart) return current;
  const t = Math.max(0, Math.min(1, (zoneProgress - blendStart) / (1 - blendStart)));
  return {
    ...current,
    skyTop: lerpColor(current.skyTop, next.skyTop, t),
    skyMid: lerpColor(current.skyMid, next.skyMid, t),
    skyHorizon: lerpColor(current.skyHorizon, next.skyHorizon, t),
    farMountain: lerpColor(current.farMountain, next.farMountain, t),
    nearHill: lerpColor(current.nearHill, next.nearHill, t),
    grassTop: lerpColor(current.grassTop, next.grassTop, t),
    grassTrim: lerpColor(current.grassTrim, next.grassTrim, t),
    dirtMain: lerpColor(current.dirtMain, next.dirtMain, t),
    dirtDark: lerpColor(current.dirtDark, next.dirtDark, t),
    dirtAccent: lerpColor(current.dirtAccent, next.dirtAccent, t),
  };
}

/**
 * High-DPI Illustrated 2D & Modern Lighting Render Pipeline (v7.0 Horizons Overhaul).
 * Automatically scales to the canvas's physical pixel resolution so vector shapes,
 * lighting gradients, Verlet cloth, and HD-2D backdrops render razor-sharp on Retina/HiDPI displays.
 */
export function renderGameWorld(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  mode: OrientationMode = 'landscape',
  env?: RenderEnvironment,
  screenWidth?: number,
  screenHeight?: number,
): void {
  const view = getRenderViewport(mode, screenWidth, screenHeight);
  const scaleX = ctx.canvas.width > 0 ? ctx.canvas.width / view.width : 1;
  const scaleY = ctx.canvas.height > 0 ? ctx.canvas.height / view.height : 1;

  const christmasTheme = Boolean(env?.christmasTheme ?? state.christmasTheme);
  const winterTheme = !christmasTheme && Boolean(env?.winterTheme);
  const neonTheme = !christmasTheme && !winterTheme && Boolean(env?.neonTheme);
  const biome = christmasTheme
    ? CHRISTMAS_BIOME_PALETTE
    : winterTheme
      ? WINTER_BIOME_PALETTE
      : neonTheme
        ? NEON_BIOME_PALETTE
        : getBlendedBiome(state);
  const nightFactor = typeof env?.nightFactor === 'number' ? env.nightFactor : 0;

  ctx.save();
  ctx.scale(scaleX, scaleY);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Camera framing + trauma^2 camera shake
  ctx.save();
  ctx.translate(-view.cameraX, view.worldOffsetY);
  if (state.shakeTrauma > 0.01) {
    const mag = state.shakeTrauma * state.shakeTrauma * 6;
    const ox = Math.sin(state.elapsed * 67) * mag;
    const oy = Math.cos(state.elapsed * 83) * mag;
    ctx.translate(ox, oy);
  }

  // 1. Backdrop, Sky, Clouds & Midground Foliage
  drawIllustratedBackdrop(ctx, state, biome, view, nightFactor, winterTheme, christmasTheme, neonTheme);
  // 2. Directional Sunbeams / God-Rays
  drawSunbeamsAndAtmosphere(ctx, state, biome, view, nightFactor);
  // 3. Terrain, Puddles/Ice/Snowdrifts, Wet Reflections & Geysers
  drawIllustratedGround(ctx, state, biome, view, neonTheme);
  drawWetGroundReflections(ctx, state, biome, view);
  drawIllustratedGeysers(ctx, state);
  // 4. Platforms, Contact Shadows & Best-Distance Flag / Ghost
  drawGhostAndFlag(ctx, state, view);
  drawIllustratedPlatforms(ctx, state, biome, neonTheme);
  drawContactShadows(ctx, state);
  // 5. Pickups, Hazards, Bosses, Pet, Hero, Particles & Debris
  drawIllustratedPickups(ctx, state);
  drawIllustratedHazards(ctx, state, neonTheme);
  drawIllustratedBossAndProjectiles(ctx, state);
  drawIllustratedPet(ctx, state);
  drawIllustratedPlayer(ctx, state);
  drawParticlesDebrisAndPopups(ctx, state);
  // 6. 3-Plane Weather, Lightning Bolts, Thermals & Fog
  drawWeatherEffects(ctx, state, view);
  // 7. Additive Dynamic Lighting Pass (Hero Lantern, Beacons, Lightning Flash)
  drawDynamicLightingPass(ctx, state, view, nightFactor, neonTheme);
  // 8. Cinematic Foreground Silhouettes
  drawForegroundSilhouettes(ctx, state, biome, view);

  ctx.restore();

  // 9. Screen-Space Vignette, Frost Rim, Heat Glow & Low-HP Pulse
  drawScreenPostEffects(ctx, state, view, neonTheme);
  ctx.restore();
}
