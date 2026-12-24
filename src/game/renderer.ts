import { resolveBackdropId } from './artAssets';
import {
  BIOMES,
  VIRTUAL_HEIGHT,
  VIRTUAL_WIDTH,
} from './constants';
import { drawIllustratedBackdrop } from './render/backdropRenderer';
import {
  sharedBiomeTransition,
  type VisualBackdropId,
} from './render/biomeTransition';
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
  PLASTIC_BIOME_PALETTE,
  WINTER_BIOME_PALETTE,
  type WeatherCondition,
} from './weather';

export interface RenderEnvironment {
  winterTheme?: boolean;
  christmasTheme?: boolean;
  neonTheme?: boolean;
  plasticTheme?: boolean;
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

/**
 * True HD-2D Cinema Render Pipeline (v8.5):
 * - Dynamic camera (speed look-ahead, altitude soft-follow, micro-zoom punch, Title diorama sweep)
 * - Ultra-smooth C2 quintic & staggered 4-plane depth-wave biome crossfade (zero snaps, zero GC churn!)
 * - Full LEGO-like Plastic Brick Mode (studded baseplates, interlocking ABS bricks, plastic studs & cones)
 * - Biome-tailored crossfading ambient motes, expanding shockwave rings & peripheral velocity speed lines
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
  const plasticTheme = !christmasTheme && !winterTheme && !neonTheme && Boolean(env?.plasticTheme);

  const targetPalette: BiomePalette = christmasTheme
    ? CHRISTMAS_BIOME_PALETTE
    : winterTheme
      ? WINTER_BIOME_PALETTE
      : neonTheme
        ? NEON_BIOME_PALETTE
        : plasticTheme
          ? PLASTIC_BIOME_PALETTE
          : BIOMES[state.zoneIndex % BIOMES.length];

  const targetId: VisualBackdropId = plasticTheme
    ? 'plastic'
    : resolveBackdropId(state, winterTheme, christmasTheme, neonTheme);

  const allowAnticipation =
    !christmasTheme &&
    !winterTheme &&
    !neonTheme &&
    !plasticTheme &&
    state.gameMode !== 'odyssey';

  const transition = sharedBiomeTransition.update({
    elapsed: state.elapsed,
    targetId,
    targetPalette,
    zoneIndex: state.zoneIndex,
    isTitle: state.phase === 'title',
    distance: state.distance,
    allowAnticipation,
  });

  const biome = transition.palette;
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

  // 1. Ultra-smooth Staggered 4-Plane Parallax Backdrop (or LEGO-like Brick Diorama) + Sunbeams
  drawIllustratedBackdrop(
    ctx,
    state,
    biome,
    view,
    nightFactor,
    winterTheme,
    christmasTheme,
    neonTheme,
    plasticTheme,
    transition,
  );
  drawSunbeamsAndAtmosphere(ctx, state, biome, view, nightFactor, transition);

  // 2. Crisp 16-Bit Pixel-Art Terrain / Glossy Studded Baseplate, Platforms & Reflections
  ctx.imageSmoothingEnabled = false;
  drawGround(ctx, state, biome, view, activeWeather, christmasTheme, neonTheme, plasticTheme, transition);
  drawWeatherSurfacePatches(ctx, state);
  drawWetGroundReflections(ctx, state, biome, view);
  drawGeysers(ctx, state);
  drawBestDistanceFlag(ctx, state, view);
  drawPlatforms(ctx, state, biome, activeWeather, christmasTheme, neonTheme, plasticTheme);

  // 3. Soft Additive Glows UNDER Sprites (keeps pixel artwork razor-sharp on top!)
  drawUnderSpriteGlows(ctx, state, nightFactor, neonTheme);

  // 4. Crisp Pickups, Hazards, Bosses, Ghost, Pet, Hero & Particles/Debris (with Plastic Brick Mode!)
  ctx.imageSmoothingEnabled = false;
  drawPickups(ctx, state, plasticTheme);
  drawHazards(ctx, state, view, christmasTheme, neonTheme, plasticTheme);
  drawBoss(ctx, state);
  drawBossProjectiles(ctx, state, christmasTheme);
  drawGhostRunner(ctx, state, view);
  drawPet(ctx, state);
  drawPlayer(ctx, state, plasticTheme);
  drawParticlesAndPopups(ctx, state, view, plasticTheme);
  drawPixelDebris(ctx, state, plasticTheme);

  // 5. Cross-fading Biome Ambient Life Motes & Expanding Radial Impact Shockwave Rings
  ctx.imageSmoothingEnabled = true;
  drawBiomeAmbientMotes(
    ctx,
    state,
    biome,
    view,
    winterTheme,
    christmasTheme,
    neonTheme,
    plasticTheme,
    transition,
  );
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
