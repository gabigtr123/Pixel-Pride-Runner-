import {
  BIOMES,
  DISTANCE_PER_ZONE,
  VIRTUAL_HEIGHT,
  VIRTUAL_WIDTH,
} from './constants';
import { drawIllustratedBackdrop } from './render/backdropRenderer';
import {
  type ActiveWeather,
  drawBestDistanceFlag,
  drawBoss,
  drawBossProjectiles,
  drawGeysers,
  drawGhostRunner,
  drawGround,
  drawHazards,
  drawParticlesAndPopups,
  drawPet,
  drawPickups,
  drawPixelDebris,
  drawPlatforms,
  drawPlayer,
  drawWeatherSurfacePatches,
} from './render/hd2dWorldRenderer';
import {
  drawBiomeAmbientMotes,
  drawImpactRings,
  drawSpeedLinesAndPostJuice,
} from './render/juiceRenderer';
import {
  drawLightningFlashOverlay,
  drawScreenPostEffects,
  drawSunbeamsAndAtmosphere,
  drawUnderSpriteGlows,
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
 * True HD-2D Cinema Render Pipeline (v8.0 "Apex Overdrive"):
 * - Dynamic camera (speed look-ahead, altitude soft-follow, micro-zoom punch, Title diorama sweep)
 * - Smooth 2.4s cross-fading high-DPI painted WebP backdrops, volumetric weather & 2D lighting
 * - Razor-sharp 16-bit pixel-art sprites, masonry ground tiles, platforms, enemies & 8 bosses
 * - Biome-tailored ambient life motes, expanding shockwave rings & peripheral velocity speed lines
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
  const activeWeather: ActiveWeather =
    env?.weatherOverride !== undefined && env.weatherOverride !== null
      ? env.weatherOverride
      : state.weather.current !== 'clear'
        ? state.weather.current
        : (biome.weather ?? null);

  ctx.save();
  ctx.scale(scaleX, scaleY);

  // Dynamic v8 Camera framing: subtle Title diorama zoom -> Playing action sweep + look-ahead + micro-zoom + trauma^2 shake
  ctx.save();
  const cam = state.camera;
  const titleBlend = 1 - Math.max(0, Math.min(1, cam.launchProgress));
  const dioramaZoom = 1 + titleBlend * 0.035;
  const effectiveZoom = Math.max(0.95, Math.min(1.07, cam.zoom * dioramaZoom));
  if (Math.abs(effectiveZoom - 1) > 0.001) {
    const pivotX = view.width * 0.36;
    const pivotY = view.height * 0.56;
    ctx.translate(pivotX, pivotY);
    ctx.scale(effectiveZoom, effectiveZoom);
    ctx.translate(-pivotX, -pivotY);
  }
  const camShiftX = -view.cameraX - cam.lookAheadX;
  const camShiftY = view.worldOffsetY + cam.offsetY - titleBlend * 4;
  ctx.translate(camShiftX, camShiftY);

  if (state.shakeTrauma > 0.01) {
    const mag = state.shakeTrauma * state.shakeTrauma * 6;
    const ox = Math.round(Math.sin(state.elapsed * 67) * mag);
    const oy = Math.round(Math.cos(state.elapsed * 83) * mag);
    ctx.translate(ox, oy);
  }

  // 1. High-DPI Smooth Painted HD-2D Backdrop (2.4s cross-fade + twinkling stars + sky birds) + God-Rays
  drawIllustratedBackdrop(ctx, state, biome, view, nightFactor, winterTheme, christmasTheme, neonTheme);
  drawSunbeamsAndAtmosphere(ctx, state, biome, view, nightFactor);

  // 2. Crisp 16-Bit Pixel-Art Terrain, Masonry Bricks, Weather Surface Patches & Wet Reflections
  ctx.imageSmoothingEnabled = false;
  drawGround(ctx, state, biome, view, activeWeather, christmasTheme, neonTheme);
  drawWeatherSurfacePatches(ctx, state);
  drawWetGroundReflections(ctx, state, biome, view);
  drawGeysers(ctx, state);
  drawBestDistanceFlag(ctx, state, view);
  drawPlatforms(ctx, state, biome, activeWeather, christmasTheme, neonTheme);

  // 3. Soft Additive Glows UNDER Sprites (keeps pixel artwork razor-sharp on top!)
  drawUnderSpriteGlows(ctx, state, nightFactor, neonTheme);

  // 4. Crisp 16-Bit Pixel-Art Pickups, Hazards, Bosses, Ghost, Pet, Hero & Particles/Debris
  ctx.imageSmoothingEnabled = false;
  drawPickups(ctx, state);
  drawHazards(ctx, state, view, christmasTheme, neonTheme);
  drawBoss(ctx, state);
  drawBossProjectiles(ctx, state, christmasTheme);
  drawGhostRunner(ctx, state, view);
  drawPet(ctx, state);
  drawPlayer(ctx, state);
  drawParticlesAndPopups(ctx, state, view);
  drawPixelDebris(ctx, state);

  // 5. v8 Biome Ambient Life Motes & Expanding Radial Impact Shockwave Rings
  ctx.imageSmoothingEnabled = true;
  drawBiomeAmbientMotes(ctx, state, biome, view, winterTheme, christmasTheme, neonTheme);
  drawImpactRings(ctx, state);

  // 6. High-DPI Smooth Weather Engine (3-Plane Rain/Splashes, Jagged Lightning, Snow, Fog, Thermals, Wind)
  drawWeatherEffects(ctx, state, view);
  drawLightningFlashOverlay(ctx, state, view);

  ctx.restore();

  // 7. Screen-Space Vignette, Frost Rim, Heat Glow, Low-HP Pulse & v8 Speed Lines / Apex Flow Rim
  drawScreenPostEffects(ctx, state, view, neonTheme);
  drawSpeedLinesAndPostJuice(ctx, state, view);
  ctx.restore();
}
