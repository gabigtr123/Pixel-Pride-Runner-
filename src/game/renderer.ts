import { resolveBackdropId } from './artAssets';
import { wrapIndex } from './codec';
import {
  BIOMES,
  FALL_GRAVITY,
  GRAVITY,
  GROUND_Y,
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
import { drawScreenRainLens2D, drawWeatherEffects } from './render/weatherRenderer';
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
  showPhysicsVectors?: boolean;
}

function drawVectorArrow(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  dx: number,
  dy: number,
  color: string,
  label?: string,
): void {
  const len = Math.hypot(dx, dy);
  if (len < 3) return;
  const x1 = x0 + dx;
  const y1 = y0 + dy;
  const ux = dx / len;
  const uy = dy / len;
  const head = Math.min(5, len * 0.35);

  ctx.strokeStyle = '#080C1C';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();

  ctx.strokeStyle = color;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - ux * head - uy * head * 0.55, y1 - uy * head + ux * head * 0.55);
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - ux * head + uy * head * 0.55, y1 - uy * head - ux * head * 0.55);
  ctx.stroke();

  if (label) {
    ctx.font = 'bold 6px monospace';
    let lx = x1 + 2.5;
    let ly = y1 + 2;
    if (Math.abs(dx) >= Math.abs(dy)) {
      if (dx < 0) {
        ctx.textAlign = 'right';
        lx = x1 - 2.5;
      } else {
        ctx.textAlign = 'left';
      }
    } else if (dy < 0) {
      ctx.textAlign = 'center';
      lx = x1;
      ly = y1 - 3;
    } else {
      ctx.textAlign = 'left';
      lx = x1 + 3;
      ly = y1 + 3;
    }
    ctx.fillStyle = '#080C1C';
    ctx.fillText(label, lx + 0.6, ly + 0.6);
    ctx.fillStyle = color;
    ctx.fillText(label, lx, ly);
    ctx.textAlign = 'left';
  }
}

/**
 * Draws real-time scientific physics force/velocity vectors, parabolic jump trajectory
 * preview y(t) = y_0 + v_y*t + 0.5*g*t^2, and spinning debris velocity vectors in world space.
 */
function drawPhysicsVectorOverlay(ctx: CanvasRenderingContext2D, state: GameState): void {
  const p = state.player;
  const pt = state.physicsTelemetry;
  const cx = p.x + p.width * 0.5;
  const cy = p.y - p.height * 0.5;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1. Parabolic ballistic trajectory arc when airborne: y(t) = y0 + vy*t + 0.5*g*t^2
  if (!p.onGround && p.dashTimer <= 0 && !p.koActive) {
    const g = p.vy < 0 ? GRAVITY : FALL_GRAVITY;
    ctx.fillStyle = 'rgba(120, 240, 255, 0.72)';
    for (let step = 1; step <= 10; step++) {
      const t = step * 0.045;
      const px = cx + state.speed * t * 0.32;
      const py = p.y + p.vy * t + 0.5 * g * t * t;
      if (py > GROUND_Y) break;
      ctx.beginPath();
      ctx.arc(px, py, step % 2 === 0 ? 1.4 : 1.0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 2. Center-of-mass crosshair
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(cx, cy, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // 3. Velocity vector v (cyan)
  const vdx = Math.max(-42, Math.min(42, (state.speed + p.vxImpulse) * 0.14));
  const vdy = Math.max(-36, Math.min(36, p.vy * 0.095));
  drawVectorArrow(ctx, cx, cy, vdx, vdy, '#58F0FF', 'v');

  // 4. Gravity mg (gold) & Ground Normal Force N (emerald when grounded)
  drawVectorArrow(ctx, cx, cy, 0, 18, '#FFE05C', 'mg');
  if (p.onGround) {
    drawVectorArrow(ctx, cx, p.y, 0, -22, '#78F0A8', 'N');
  }

  // 5. Quadratic Aerodynamic Drag Force F_d (coral-red, opposing airflow)
  const dragLen = Math.min(28, pt.dragForceN * 0.32);
  if (dragLen >= 3) {
    drawVectorArrow(ctx, cx, cy - 3, -dragLen, 0, '#FF6878', 'Fd');
  }

  // 6. Active rigid-body debris velocity vectors (visualizes Magnus curve & oblique bounce)
  for (let i = 0; i < state.debris.length; i++) {
    const d = state.debris[i];
    if (!d.active) continue;
    const ddx = Math.max(-18, Math.min(18, d.vx * 0.07));
    const ddy = Math.max(-18, Math.min(18, d.vy * 0.07));
    if (Math.hypot(ddx, ddy) >= 3) {
      drawVectorArrow(ctx, d.x, d.y, ddx, ddy, 'rgba(120, 240, 168, 0.85)');
    }
  }

  ctx.restore();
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
          : BIOMES[wrapIndex(state.zoneIndex, BIOMES.length)];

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
  drawWeatherSurfacePatches(ctx, state, plasticTheme);
  drawWetGroundReflections(ctx, state, biome, view);
  drawGeysers(ctx, state);
  drawBestDistanceFlag(ctx, state, view);
  drawPlatforms(ctx, state, biome, activeWeather, christmasTheme, neonTheme, plasticTheme);

  // 3. Soft Additive Glows UNDER Sprites (keeps pixel artwork razor-sharp on top!)
  drawUnderSpriteGlows(ctx, state);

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

  // 6b. Optional Scientific Physics Vector & Parabolic Trajectory Lab Overlay
  if (env?.showPhysicsVectors) {
    drawPhysicsVectorOverlay(ctx, state);
  }

  ctx.restore();

  // 7. Screen-Space Vignette, Frost Rim, Heat Glow, Low-HP Pulse & v8 Speed Lines / Apex Flow Rim
  drawScreenPostEffects(ctx, state, view, neonTheme);
  drawSpeedLinesAndPostJuice(ctx, state, view);
  ctx.restore();

  // 8. Dramatic Camera-Lens Raindrops (localized optical blur, convex refraction, splash bursts & sliding drips)
  drawScreenRainLens2D(ctx, state);
}
