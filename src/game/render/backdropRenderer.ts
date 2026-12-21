import { getBackdropImage, resolveBackdropId, type BackdropId } from '../artAssets';
import { BACKDROP_CROSSFADE_SECONDS, GROUND_Y } from '../constants';
import type { BiomePalette, GameState, RenderViewport } from '../types';

/**
 * Pixel Stride v8.1 "Worldcraft" — True Multi-Plane Seamless HD-2D Panorama Engine.
 *
 * Combines:
 *  - Plane 0 (0.10x): Seamlessly pre-wrapped non-mirrored HD-2D painted panoramas (ZERO Rorschach
 *                     mirror seams, ZERO fake foreground ledges!) with smooth cross-fades,
 *                     natural day/night atmospheric tinting, twinkling stars & clear-sky birds
 *  - Plane 1 (0.20x): Soft drifting translucent valley mist gliding over the lower horizon
 *  - Plane 2 (0.52x): Fast low-profile trackside silhouette props hugging GROUND_Y (fences,
 *                     warm lanterns, bushes, cacti, cyber beacons, kelp, brass pipes, crystals)
 *                     to bridge the distant vista into the 1.0x shaded foreground terrain
 */

// Smooth cross-fade state between seamless panoramas
let activeBackdropId: BackdropId | null = null;
let prevBackdropId: BackdropId | null = null;
let crossfadeStartElapsed = 0;
let lastObservedElapsed = 0;

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(255,255,255,${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [128, 128, 128];
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function mixHex(hexA: string, hexB: string, t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const [ar, ag, ab] = parseHexRgb(hexA);
  const [br, bg, bb] = parseHexRgb(hexB);
  const r = Math.round(ar + (br - ar) * clamped);
  const g = Math.round(ag + (bg - ag) * clamped);
  const b = Math.round(ab + (bb - ab) * clamped);
  return `rgb(${r},${g},${b})`;
}

/** Deterministic integer hash for seamless procedural foreground prop placement. */
function tileHash(index: number, salt: number): number {
  let n = Math.imul(index ^ (salt * 374761393), 668265263);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function drawSeamlessPanoramaImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  state: GameState,
  left: number,
  top: number,
  width: number,
  spanH: number,
  alpha: number,
): void {
  if (alpha <= 0.005) return;
  const aspect =
    img.naturalWidth > 0 && img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 500 / 309;
  const drawH = Math.max(spanH, 246);
  const drawW = drawH * aspect;
  const drawY = GROUND_Y - drawH + 2;
  // True seamless direct tiling at 0.10x parallax — ZERO mirror-flipping (no Rorschach seams!)
  const scrollX = state.worldScroll * 0.10;
  const firstTile = Math.floor((left + scrollX) / drawW) - 1;
  const lastTile = Math.ceil((left + width + scrollX) / drawW) + 1;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.beginPath();
  ctx.rect(left, top, width, spanH + 4);
  ctx.clip();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  for (let t = firstTile; t <= lastTile; t++) {
    const x = t * drawW - scrollX;
    ctx.drawImage(img, x, drawY, drawW + 1.2, drawH);
  }
  ctx.restore();
}

export function drawIllustratedBackdrop(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  biome: BiomePalette,
  view: RenderViewport,
  nightFactor: number,
  winterTheme: boolean,
  christmasTheme: boolean,
  neonTheme: boolean,
): void {
  const left = view.cameraX - 64;
  const width = view.width + 128;
  const right = left + width;
  const top = -view.worldOffsetY - 48;
  const spanH = GROUND_Y - top;
  const effectiveNight = christmasTheme || neonTheme ? 0 : Math.max(0, Math.min(1, nightFactor));

  // 1. Multi-stop sky gradient (seamless upper-sky extension for tall portrait screens & fallback)
  const skyGrad = ctx.createLinearGradient(0, top, 0, GROUND_Y);
  skyGrad.addColorStop(0, biome.skyTop);
  skyGrad.addColorStop(0.55, biome.skyMid);
  skyGrad.addColorStop(1, biome.skyHorizon);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(left, top, width, spanH);

  // 2. Smooth cross-fade state between seamless non-mirrored panoramas
  const backdropId = resolveBackdropId(state, winterTheme, christmasTheme, neonTheme);
  if (state.elapsed < lastObservedElapsed - 0.5) {
    activeBackdropId = backdropId;
    prevBackdropId = null;
    crossfadeStartElapsed = state.elapsed;
  }
  lastObservedElapsed = state.elapsed;

  if (activeBackdropId === null) {
    activeBackdropId = backdropId;
  } else if (activeBackdropId !== backdropId) {
    prevBackdropId = activeBackdropId;
    activeBackdropId = backdropId;
    crossfadeStartElapsed = state.elapsed;
  }

  let fadeT = 1;
  if (prevBackdropId !== null) {
    const fadeDuration = state.phase === 'title' ? 0.45 : BACKDROP_CROSSFADE_SECONDS;
    const dtFade = Math.max(0, state.elapsed - crossfadeStartElapsed);
    fadeT = Math.min(1, dtFade / fadeDuration);
    if (fadeT >= 1) {
      prevBackdropId = null;
    }
  }

  const curImg = getBackdropImage(backdropId);
  const prevImg = prevBackdropId ? getBackdropImage(prevBackdropId) : null;

  if (curImg) {
    if (prevImg && fadeT < 1) {
      drawSeamlessPanoramaImage(ctx, prevImg, state, left, top, width, spanH, 1);
      const smooth = fadeT * fadeT * (3 - 2 * fadeT);
      drawSeamlessPanoramaImage(ctx, curImg, state, left, top, width, spanH, smooth);
    } else {
      drawSeamlessPanoramaImage(ctx, curImg, state, left, top, width, spanH, 1);
    }
  } else {
    drawFallbackRidges(ctx, state, biome, left, right);
  }

  // 3. Smooth Day/Night atmospheric color wash (skip for permanently vivid Christmas & Neon themes)
  if (!christmasTheme && !neonTheme && effectiveNight > 0.03) {
    const dusk = Math.sin(effectiveNight * Math.PI);
    if (dusk > 0.12) {
      ctx.fillStyle = `rgba(255, 118, 64, ${(dusk * 0.12).toFixed(3)})`;
      ctx.fillRect(left, top, width, spanH);
    }
    ctx.fillStyle = `rgba(8, 12, 36, ${(effectiveNight * 0.44).toFixed(3)})`;
    ctx.fillRect(left, top, width, spanH);
  }

  // 4. Crisp twinkling pixel stars during Night or Starlight/Astral biomes
  const starVisibility = Math.max(
    effectiveNight > 0.25 ? (effectiveNight - 0.25) / 0.75 : 0,
    backdropId === 'starlight' || backdropId === 'astral' ? 0.65 : 0,
  );
  if (starVisibility > 0.08 && state.weather.fogDensity < 0.65) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const starSpanY = Math.min(126, spanH * 0.52);
    for (let i = 0; i < 24; i++) {
      const sx =
        left +
        ((((i * 79 + Math.floor(i * 17) - state.worldScroll * 0.02) % width) + width) % width);
      const sy = top + 12 + ((i * 43) % Math.max(24, Math.floor(starSpanY)));
      const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(state.elapsed * (2.2 + (i % 4) * 0.9) + i * 2.1));
      const a = starVisibility * twinkle * (1 - state.weather.fogDensity * 0.7);
      if (a <= 0.08) continue;
      ctx.fillStyle =
        i % 5 === 0
          ? `rgba(180, 232, 255, ${a.toFixed(3)})`
          : i % 7 === 0
            ? `rgba(255, 236, 176, ${a.toFixed(3)})`
            : `rgba(255, 255, 255, ${a.toFixed(3)})`;
      const size = i % 6 === 0 ? 2 : 1;
      ctx.fillRect(Math.round(sx), Math.round(sy), size, size);
    }
    ctx.restore();
  }

  // 5. Distant pixel silhouette flock of sky birds on clear sunlit/dawn horizons
  const birdsAllowed =
    (backdropId === 'highlands' || backdropId === 'dawn' || backdropId === 'canyon') &&
    effectiveNight < 0.35 &&
    state.weather.current !== 'storm' &&
    state.weather.current !== 'snow' &&
    state.weather.fogDensity < 0.45;
  if (birdsAllowed) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const birdSpan = width + 80;
    const flockBaseX =
      left + (((birdSpan - ((state.elapsed * 15 + state.worldScroll * 0.05) % birdSpan)) + birdSpan) % birdSpan) - 40;
    const flockBaseY = Math.max(top + 32, GROUND_Y - 126 + Math.sin(state.elapsed * 0.55) * 8);
    ctx.fillStyle = backdropId === 'canyon' || backdropId === 'dawn' ? 'rgba(64, 28, 48, 0.5)' : 'rgba(28, 46, 74, 0.45)';
    for (let b = 0; b < 4; b++) {
      const bx = Math.round(flockBaseX + b * 11 + (b % 2) * 3);
      const by = Math.round(flockBaseY + Math.abs(b - 1.5) * 4.5 + Math.sin(state.elapsed * 2.4 + b) * 2);
      const wingUp = Math.sin(state.elapsed * 7.5 + b * 1.4) > 0;
      ctx.fillRect(bx, by, 1, 1);
      ctx.fillRect(bx - 2, wingUp ? by - 1 : by + 1, 2, 1);
      ctx.fillRect(bx + 1, wingUp ? by - 1 : by + 1, 2, 1);
    }
    ctx.restore();
  }

  // 6. Plane 1 (0.20x): Soft drifting translucent valley mist veil bridging far peaks -> foreground
  drawDriftingValleyMist(ctx, state, biome, left, width, backdropId, effectiveNight);

  // 7. Plane 2 (0.52x): Fast low-profile trackside silhouette props right behind GROUND_Y
  //    Creates true multi-speed parallax depth while leaving 90% of the panoramic vista wide open!
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  drawTracksideParallaxProps(ctx, state, biome, backdropId, left, right, effectiveNight, christmasTheme);
  ctx.restore();

  // 8. Soft horizon contrast rim right above GROUND_Y so pixel sprites & hazards stay razor-sharp
  const hazeGrad = ctx.createLinearGradient(0, GROUND_Y - 38, 0, GROUND_Y);
  hazeGrad.addColorStop(0, 'rgba(8, 12, 28, 0)');
  hazeGrad.addColorStop(
    1,
    neonTheme
      ? 'rgba(20, 8, 48, 0.42)'
      : state.weather.fogDensity > 0.25
        ? `rgba(205, 224, 240, ${(0.20 + state.weather.fogDensity * 0.22).toFixed(3)})`
        : 'rgba(8, 12, 28, 0.28)',
  );
  ctx.fillStyle = hazeGrad;
  ctx.fillRect(left, GROUND_Y - 38, width, 38);
}

function drawDriftingValleyMist(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  biome: BiomePalette,
  left: number,
  width: number,
  id: BackdropId,
  effectiveNight: number,
): void {
  const mistAlpha =
    id === 'neon'
      ? 0.08
      : id === 'volcanic'
        ? 0.09
        : effectiveNight > 0.4
          ? 0.07
          : 0.11;
  const mistCol =
    id === 'neon'
      ? 'rgba(255, 72, 168, '
      : id === 'volcanic'
        ? 'rgba(255, 124, 56, '
        : id === 'atlantis'
          ? 'rgba(110, 248, 238, '
          : 'rgba(235, 246, 255, ';

  ctx.save();
  const mistScroll = state.worldScroll * 0.20 + state.elapsed * 5.5;
  const bandW = 160;
  const first = Math.floor((left + mistScroll) / bandW) - 1;
  const last = Math.ceil((left + width + mistScroll) / bandW) + 1;
  for (let i = first; i <= last; i++) {
    const cx = i * bandW - mistScroll + bandW * 0.5;
    const cy = GROUND_Y - 18 - (Math.abs(i * 17) % 14);
    const rx = 68 + (Math.abs(i * 23) % 28);
    const ry = 10 + (Math.abs(i * 11) % 6);
    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, rx);
    g.addColorStop(0, `${mistCol}${mistAlpha.toFixed(3)})`);
    g.addColorStop(1, `${mistCol}0)`);
    ctx.fillStyle = g;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // Subtle biome color harmonize tint near lower edge
  const harmonizer = ctx.createLinearGradient(0, GROUND_Y - 24, 0, GROUND_Y);
  harmonizer.addColorStop(0, 'rgba(0,0,0,0)');
  harmonizer.addColorStop(1, hexToRgba(biome.nearHill, 0.16));
  ctx.fillStyle = harmonizer;
  ctx.fillRect(left, GROUND_Y - 24, width, 24);
  ctx.restore();
}

function drawTracksideParallaxProps(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  biome: BiomePalette,
  id: BackdropId,
  left: number,
  right: number,
  effectiveNight: number,
  christmasTheme: boolean,
): void {
  const nearScroll = state.worldScroll * 0.52;
  const darkCol =
    effectiveNight > 0.05
      ? mixHex(biome.nearHill, '#091020', 0.72)
      : mixHex(biome.nearHill, '#0C1424', 0.46);
  const accentCol =
    effectiveNight > 0.05
      ? mixHex(biome.grassTrim, '#162842', 0.65)
      : mixHex(biome.grassTrim, biome.nearHill, 0.35);

  const cellW = 84;
  const first = Math.floor((left + nearScroll) / cellW) - 1;
  const last = Math.ceil((right + nearScroll) / cellW) + 1;

  for (let i = first; i <= last; i++) {
    const r1 = tileHash(i, 701);
    const r2 = tileHash(i, 709);
    const x = Math.round(i * cellW - nearScroll);

    if (id === 'highlands' || id === 'dawn') {
      if (r1 < 0.38) {
        // Low rustic fence section hugging track edge
        ctx.fillStyle = '#241816';
        ctx.fillRect(x + 10, GROUND_Y - 10, 2, 10);
        ctx.fillRect(x + 28, GROUND_Y - 10, 2, 10);
        ctx.fillRect(x + 46, GROUND_Y - 10, 2, 10);
        ctx.fillStyle = '#4E3226';
        ctx.fillRect(x + 8, GROUND_Y - 8, 42, 2);
        ctx.fillRect(x + 8, GROUND_Y - 4, 42, 2);
      } else if (r1 < 0.75) {
        // Shaded wildflower bush silhouette
        const bw = 18 + Math.round(r2 * 14);
        ctx.fillStyle = darkCol;
        ctx.fillRect(x + 16, GROUND_Y - 7, bw, 7);
        ctx.fillRect(x + 19, GROUND_Y - 10, bw - 6, 4);
        ctx.fillStyle = accentCol;
        ctx.fillRect(x + 19, GROUND_Y - 9, bw - 8, 2);
        ctx.fillStyle = id === 'dawn' ? '#FFB8D8' : '#FFE868';
        ctx.fillRect(x + 22, GROUND_Y - 6, 2, 1);
        ctx.fillRect(x + 22 + Math.floor(bw * 0.42), GROUND_Y - 8, 2, 1);
      } else {
        // Warm wooden trail lantern post
        ctx.fillStyle = '#241818';
        ctx.fillRect(x + 34, GROUND_Y - 18, 2, 18);
        ctx.fillRect(x + 34, GROUND_Y - 18, 6, 2);
        ctx.fillStyle = effectiveNight > 0.25 ? '#FFE478' : '#D8B464';
        ctx.fillRect(x + 38, GROUND_Y - 16, 3, 3);
      }
    } else if (id === 'canyon') {
      if (r1 < 0.48) {
        const cx = x + 32;
        const ch = 14 + Math.round(r2 * 7);
        ctx.fillStyle = darkCol;
        ctx.fillRect(cx, GROUND_Y - ch, 4, ch);
        ctx.fillRect(cx - 4, GROUND_Y - ch + 5, 4, 2);
        ctx.fillRect(cx - 4, GROUND_Y - ch + 2, 2, 4);
        ctx.fillRect(cx + 4, GROUND_Y - ch + 6, 4, 2);
        ctx.fillRect(cx + 6, GROUND_Y - ch + 3, 2, 4);
      } else {
        ctx.fillStyle = darkCol;
        ctx.fillRect(x + 18, GROUND_Y - 7, 20, 7);
        ctx.fillRect(x + 22, GROUND_Y - 10, 11, 3);
      }
    } else if (id === 'starlight') {
      ctx.fillStyle = '#121830';
      for (let p = 0; p < 4; p++) {
        ctx.fillRect(x + 10 + p * 10, GROUND_Y - 9, 2, 9);
      }
      ctx.fillRect(x + 8, GROUND_Y - 7, 36, 2);
      if (r1 > 0.48) {
        ctx.fillRect(x + 56, GROUND_Y - 20, 2, 20);
        ctx.fillRect(x + 53, GROUND_Y - 21, 8, 2);
        ctx.fillStyle = '#FFE484';
        ctx.fillRect(x + 55, GROUND_Y - 19, 4, 3);
      }
    } else if (id === 'winter' || christmasTheme) {
      ctx.fillStyle = '#8EB8DC';
      ctx.fillRect(x + 12, GROUND_Y - 5, 26, 5);
      ctx.fillStyle = '#E8F6FF';
      ctx.fillRect(x + 15, GROUND_Y - 7, 20, 3);
      if (r1 > 0.5) {
        ctx.fillStyle = christmasTheme ? '#D83044' : '#3C5472';
        ctx.fillRect(x + 52, GROUND_Y - 16, 2, 16);
        ctx.fillStyle = '#FFE878';
        ctx.fillRect(x + 51, GROUND_Y - 18, 4, 3);
      }
    } else if (id === 'volcanic') {
      ctx.fillStyle = '#1E0A12';
      ctx.fillRect(x + 16, GROUND_Y - 9, 18, 9);
      ctx.fillRect(x + 21, GROUND_Y - 13, 9, 4);
      if (r1 > 0.52) {
        ctx.fillStyle = '#FF7828';
        ctx.fillRect(x + 24, GROUND_Y - 7, 2, 5);
      }
    } else if (id === 'neon') {
      ctx.fillStyle = '#180936';
      ctx.fillRect(x + 8, GROUND_Y - 9, 3, 9);
      ctx.fillRect(x + 52, GROUND_Y - 9, 3, 9);
      ctx.fillRect(x + 6, GROUND_Y - 7, 52, 2);
      const on = Math.floor(state.elapsed * 5 + i) % 2 === 0;
      ctx.fillStyle = on ? '#00F5FF' : '#FF2E97';
      ctx.fillRect(x + 8, GROUND_Y - 10, 3, 2);
      ctx.fillRect(x + 52, GROUND_Y - 10, 3, 2);
    } else if (id === 'atlantis') {
      const sway = Math.round(Math.sin(state.elapsed * 2.4 + i) * 2);
      ctx.fillStyle = '#0F4A5C';
      ctx.fillRect(x + 22, GROUND_Y - 7, 3, 7);
      ctx.fillRect(x + 22 + sway, GROUND_Y - 15, 3, 8);
      ctx.fillRect(x + 22 + sway * 2, GROUND_Y - 21, 2, 6);
      if (r1 > 0.5) {
        ctx.fillStyle = '#58F8E8';
        ctx.fillRect(x + 48, GROUND_Y - 4, 6, 2);
      }
    } else if (id === 'clockwork') {
      ctx.fillStyle = '#3E2416';
      ctx.fillRect(x + 10, GROUND_Y - 8, 44, 3);
      ctx.fillRect(x + 14, GROUND_Y - 8, 3, 8);
      ctx.fillRect(x + 44, GROUND_Y - 8, 3, 8);
      ctx.fillStyle = '#C89242';
      ctx.fillRect(x + 10, GROUND_Y - 8, 44, 1);
    } else if (id === 'astral') {
      const bob = Math.round(Math.sin(state.elapsed * 2.8 + i) * 2);
      ctx.fillStyle = '#4C2888';
      ctx.fillRect(x + 26, GROUND_Y - 13 + bob, 6, 9);
      ctx.fillStyle = '#78F0FF';
      ctx.fillRect(x + 28, GROUND_Y - 15 + bob, 2, 11);
    }
  }
}

function drawFallbackRidges(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  biome: BiomePalette,
  left: number,
  right: number,
): void {
  const farScroll = state.worldScroll * 0.10;
  ctx.fillStyle = biome.farMountain;
  ctx.beginPath();
  ctx.moveTo(left, GROUND_Y);
  for (let x = left; x <= right + 24; x += 24) {
    const wx = x + farScroll;
    const h = 44 + Math.sin(wx * 0.012) * 22 + Math.cos(wx * 0.027) * 12;
    ctx.lineTo(x, GROUND_Y - h);
  }
  ctx.lineTo(right + 24, GROUND_Y);
  ctx.closePath();
  ctx.fill();

  const nearScroll = state.worldScroll * 0.24;
  ctx.fillStyle = biome.nearHill;
  ctx.beginPath();
  ctx.moveTo(left, GROUND_Y);
  for (let x = left; x <= right + 18; x += 18) {
    const wx = x + nearScroll;
    const h = 20 + Math.sin(wx * 0.022 + 1.4) * 11 + Math.cos(wx * 0.048) * 5;
    ctx.lineTo(x, GROUND_Y - h);
  }
  ctx.lineTo(right + 18, GROUND_Y);
  ctx.closePath();
  ctx.fill();
}
