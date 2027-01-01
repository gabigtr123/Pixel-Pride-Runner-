import type { RunState, TerrainSpan, WorldStructure } from '../core/types.ts';
import { sampleRibbonY, sampleTerrain } from '../world/terrain.ts';
import { getViewportMetrics } from './camera.ts';
import { PIXEL_BIOMES, type PixelBiomePalette } from './pixelPalettes.ts';
import { getPixelSprites, type CompiledSprite, type PixelSpriteLibrary } from './pixelSprites.ts';

const INTERNAL_H = 270;

function hash2(x: number, y: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

/**
 * Pure 2D Handcrafted Pixel-Art Renderer (480x270 native pixel grid).
 * Inspired by Celeste, Dead Cells & Katana ZERO:
 * - Zero Three.js, zero mixels, zero pasted cutouts
 * - Ordered-dithered pixel sky, 5-layer pixel parallax ruins & waterfalls
 * - Autotiled pixel masonry terrain with carved viaduct arches & hanging foliage
 * - Multi-frame pixel-art warrior, scarf physics, enemies, Bosses, katana arcs & pixel lighting
 */
export class PixelArtRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly sprites: PixelSpriteLibrary;
  private width = 480;
  private height = INTERNAL_H;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('2D canvas context unavailable');
    this.ctx = ctx;
    this.sprites = getPixelSprites();
    this.resize(window.innerWidth || 1280, window.innerHeight || 720);
  }

  resize(viewW: number, viewH: number): void {
    const aspect = Math.max(1.2, Math.min(2.4, (viewW || 1280) / Math.max(1, viewH || 720)));
    this.height = INTERNAL_H;
    this.width = Math.max(360, Math.min(640, Math.round(INTERNAL_H * aspect)));
    if (this.canvas.width !== this.width || this.canvas.height !== this.height) {
      this.canvas.width = this.width;
      this.canvas.height = this.height;
    }
    this.ctx.imageSmoothingEnabled = false;
  }

  render(state: RunState): void {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;

    const W = this.width;
    const H = this.height;
    const biome = PIXEL_BIOMES[state.worldId] ?? PIXEL_BIOMES.dunes;

    // Camera shake in integer pixels
    const shakePx = state.camera.shake * 5.0;
    const shakeX = shakePx > 0.2 ? Math.round(Math.sin(state.time * 62) * shakePx) : 0;
    const shakeY = shakePx > 0.2 ? Math.round(Math.cos(state.time * 54) * shakePx * 0.75) : 0;

    const metrics = getViewportMetrics(state.camera, W, H);
    const ppm = metrics.ppm;
    const toX = (wx: number): number => Math.round((wx - metrics.worldLeft) * ppm) + shakeX;
    const toY = (wy: number): number => Math.round((metrics.worldTop - wy) * ppm) + shakeY;

    // 1. Dithered Pixel Sky + Celestial Disc + Stars + Clouds
    this.drawSky(ctx, W, H, biome, state.time, state.camera.x);

    // 2. 3-Layer Pixel-Art Parallax Mountains, Ruins, Aqueducts & Waterfalls
    this.drawParallaxWorld(ctx, W, H, biome, state.camera.x, state.camera.y, state.time);

    // 3. Background Structures (Arches back columns, Banners, Braziers, Updrafts, Ribbons, Finish Portal)
    this.drawTerrainSpans(ctx, state, biome, metrics.worldLeft, metrics.worldRight, toX, toY, ppm);
    this.drawStructures(ctx, state, biome, metrics.worldLeft, metrics.worldRight, toX, toY, ppm);

    // 4. Shimmering Pixel Light Shards
    this.drawShards(ctx, state, biome, metrics.worldLeft, metrics.worldRight, toX, toY);

    // 5. Enemies, Stage Guardian Bosses & Plasma Orbs
    this.drawEnemiesAndOrbs(ctx, state, biome, metrics.worldLeft, metrics.worldRight, toX, toY);

    // 6. Shadow Dash Afterimages, Hero Ronin & Crimson Pixel Scarf
    this.drawHero(ctx, state, biome, toX, toY);

    // 7. Sweeping Pixel Katana Slash Arcs & Shockwave Rings
    this.drawSlashes(ctx, state, toX, toY, ppm);

    // 8. Pixel Particles & Foreground Atmospheric Embers/Rain
    this.drawParticles(ctx, state, biome, toX, toY, W, H);

    // 9. Subtle Warm/Cool Pixel Lighting Pulse & Edge Vignette
    this.drawAtmospherePass(ctx, state, biome, W, H);
  }

  // ==========================================================================
  // 1. DITHERED PIXEL SKY & CELESTIAL BODY
  // ==========================================================================
  private drawSky(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    biome: PixelBiomePalette,
    time: number,
    camX: number
  ): void {
    const bands = biome.sky;
    const bandH = Math.ceil(H / bands.length);

    for (let i = 0; i < bands.length; i++) {
      const y0 = i * bandH;
      ctx.fillStyle = bands[i];
      ctx.fillRect(0, y0, W, bandH + 1);

      // Authentic 2px pixel-art Bayer dither band seam
      if (i < bands.length - 1) {
        ctx.fillStyle = bands[i + 1];
        const seamY = y0 + bandH - 4;
        for (let x = 0; x < W; x += 2) {
          ctx.fillRect(x, seamY, 1, 1);
          ctx.fillRect(x + 1, seamY + 2, 1, 1);
        }
        for (let x = 0; x < W; x += 4) {
          ctx.fillRect(x + 2, seamY - 2, 1, 1);
        }
      }
    }

    // Twinkling pixel stars
    if (biome.hasStars) {
      for (let i = 0; i < 42; i++) {
        const sx = Math.floor(hash2(i, 11) * W);
        const sy = Math.floor(hash2(i, 23) * (H * 0.52));
        const twinkle = Math.sin(time * (2.2 + (i % 4)) + i * 1.7);
        if (twinkle > -0.3) {
          ctx.fillStyle = twinkle > 0.65 ? '#ffffff' : biome.sunHalo;
          ctx.fillRect(sx, sy, 1, 1);
          if (i % 7 === 0 && twinkle > 0.7) {
            ctx.fillRect(sx - 1, sy, 3, 1);
            ctx.fillRect(sx, sy - 1, 1, 3);
          }
        }
      }
    }

    // Stepped Pixel Sun / Moon with concentric dithered halo
    const sunX = Math.round(W * 0.62 - ((camX * 0.12) % 24));
    const sunY = Math.round(H * biome.sunYFrac);
    this.fillPixelCircle(ctx, sunX, sunY, 34, biome.mistColor);
    this.fillPixelCircle(ctx, sunX, sunY, 22, biome.sunHalo + '44');
    this.fillPixelCircle(ctx, sunX, sunY, 14, biome.sunHalo);
    this.fillPixelCircle(ctx, sunX, sunY, 11, biome.sunCore);

    // Drifting pixel cloud banks
    const cloudOffset = Math.floor(camX * 0.5 + time * 2.2);
    for (let c = 0; c < 6; c++) {
      const spanW = W + 120;
      const cx = (((c * 105 - cloudOffset) % spanW) + spanW) % spanW - 60;
      const cy = 22 + (c % 3) * 18 + Math.floor(hash2(c, 5) * 8);
      const cw = 36 + (c % 3) * 16;
      ctx.fillStyle = biome.cloudShadow;
      ctx.fillRect(cx + 4, cy + 5, cw - 8, 5);
      ctx.fillStyle = biome.cloudMid;
      ctx.fillRect(cx, cy + 2, cw, 5);
      ctx.fillRect(cx + 8, cy - 2, cw - 16, 4);
      ctx.fillStyle = biome.cloudLight;
      ctx.fillRect(cx + 6, cy + 1, cw - 12, 2);
      ctx.fillRect(cx + 10, cy - 3, cw - 20, 2);
    }
  }

  private fillPixelCircle(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    color: string
  ): void {
    ctx.fillStyle = color;
    for (let dy = -r; dy <= r; dy++) {
      const dx = Math.floor(Math.sqrt(r * r - dy * dy));
      ctx.fillRect(cx - dx, cy + dy, dx * 2 + 1, 1);
    }
  }

  private drawSoftGlow(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    hexColor: string,
    maxAlpha = 0.20
  ): void {
    ctx.save();
    ctx.globalAlpha = maxAlpha * 0.35;
    this.fillPixelCircle(ctx, cx, cy, r, hexColor);
    ctx.globalAlpha = maxAlpha * 0.55;
    this.fillPixelCircle(ctx, cx, cy, Math.max(2, Math.round(r * 0.65)), hexColor);
    ctx.globalAlpha = maxAlpha;
    this.fillPixelCircle(ctx, cx, cy, Math.max(1, Math.round(r * 0.35)), hexColor);
    ctx.restore();
  }

  // ==========================================================================
  // 2. 3-LAYER PIXEL PARALLAX MOUNTAINS, RUINED CITADELS & WATERFALLS
  // ==========================================================================
  private drawParallaxWorld(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    biome: PixelBiomePalette,
    camX: number,
    camY: number,
    time: number
  ): void {
    const horizonY = Math.round(H * 0.62 + Math.max(-18, Math.min(18, camY * 1.1)));

    // Layer A: Far stepped pixel mountain range (0.08x parallax)
    const farShift = Math.floor(camX * 1.4);
    for (let x = 0; x < W; x += 2) {
      const wx = x + farShift;
      const ridge =
        Math.sin(wx * 0.016) * 24 +
        Math.sin(wx * 0.041 + 1.4) * 12 +
        Math.cos(wx * 0.008) * 14;
      const topY = Math.round(horizonY - 26 - Math.max(-12, ridge));
      ctx.fillStyle = biome.farMountain;
      ctx.fillRect(x, topY, 2, H - topY);
      // Sunlit rim highlight on right/top edge of mountain crags
      if (Math.sin(wx * 0.016 + 0.3) > 0.1) {
        ctx.fillStyle = biome.farHighlight;
        ctx.fillRect(x, topY, 2, 2);
      }
    }

    // Layer B: Mid-ground ruined pixel-art aqueducts, watchtowers & domed temples (0.22x)
    const midShift = Math.floor(camX * 4.2);
    const tileSpan = 128;
    const startTile = Math.floor((midShift - 64) / tileSpan);
    const endTile = Math.ceil((midShift + W + 64) / tileSpan);

    for (let t = startTile; t <= endTile; t++) {
      const bx = t * tileSpan - midShift;
      const kind = ((t % 3) + 3) % 3;
      const baseY = horizonY + 12;

      ctx.fillStyle = biome.midRuins;
      if (kind === 0) {
        // Ruined Aqueduct with arched openings + waterfalls in Sanctum
        ctx.fillRect(bx, baseY - 38, tileSpan, 8);
        ctx.fillRect(bx, baseY - 40, tileSpan, 2);
        for (let a = 0; a < 4; a++) {
          const px = bx + a * 32;
          ctx.fillRect(px, baseY - 30, 8, H - (baseY - 30));
          // Arch corners
          ctx.fillRect(px + 8, baseY - 30, 4, 4);
          ctx.fillRect(px + 20, baseY - 30, 4, 4);
          if (biome.hasWaterfalls && a === 1) {
            this.drawPixelWaterfall(ctx, px + 10, baseY - 30, 10, H - (baseY - 30), biome, time);
          }
        }
      } else if (kind === 1) {
        // Ancient Watchtower Spire with lit pixel windows
        const tx = bx + 36;
        ctx.fillRect(tx, baseY - 72, 28, H - (baseY - 72));
        ctx.fillRect(tx - 4, baseY - 76, 36, 5);
        ctx.fillRect(tx + 4, baseY - 86, 20, 10);
        ctx.fillRect(tx + 10, baseY - 96, 8, 10);
        ctx.fillRect(tx + 13, baseY - 104, 2, 8);
        // Glowing pixel windows
        ctx.fillStyle = biome.midWindow;
        ctx.fillRect(tx + 8, baseY - 64, 3, 6);
        ctx.fillRect(tx + 17, baseY - 64, 3, 6);
        ctx.fillRect(tx + 12, baseY - 46, 4, 8);
      } else {
        // Stepped Temple Dome Silhouette
        const dx = bx + 20;
        ctx.fillRect(dx, baseY - 44, 68, H - (baseY - 44));
        ctx.fillRect(dx + 8, baseY - 54, 52, 10);
        ctx.fillRect(dx + 18, baseY - 64, 32, 10);
        ctx.fillRect(dx + 28, baseY - 70, 12, 6);
        ctx.fillRect(dx + 33, baseY - 78, 2, 8);
        ctx.fillStyle = biome.midWindow;
        for (let w = 0; w < 3; w++) {
          ctx.fillRect(dx + 14 + w * 18, baseY - 34, 4, 7);
        }
      }
    }

    // Soft atmospheric horizon mist band separating background from playable foreground
    ctx.fillStyle = biome.mistColor;
    ctx.fillRect(0, horizonY - 6, W, 38);
    ctx.fillRect(0, horizonY + 12, W, H - horizonY);
  }

  private drawPixelWaterfall(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    biome: PixelBiomePalette,
    time: number
  ): void {
    ctx.fillStyle = biome.waterColor;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = biome.waterFoam;
    const scroll = Math.floor(time * 28);
    for (let fy = 0; fy < h; fy += 6) {
      const sy = y + ((fy + scroll) % h);
      ctx.fillRect(x + 2, sy, 2, 3);
      ctx.fillRect(x + w - 4, y + ((fy + scroll + 3) % h), 2, 2);
    }
  }

  // ==========================================================================
  // 3. AUTOTILED PIXEL-ART TERRAIN SPANS WITH CARVED VIADUCT ARCHES
  // ==========================================================================
  private drawTerrainSpans(
    ctx: CanvasRenderingContext2D,
    state: RunState,
    biome: PixelBiomePalette,
    worldLeft: number,
    worldRight: number,
    toX: (wx: number) => number,
    toY: (wy: number) => number,
    ppm: number
  ): void {
    const H = this.height;
    const stepPx = 4; // Crisp 4px terrain sampling strips aligned to pixel masonry

    for (let i = 0; i < state.spans.length; i++) {
      const span = state.spans[i];
      if (span.endX < worldLeft - 2 || span.startX > worldRight + 2) continue;
      this.drawSingleSpan(ctx, span, biome, worldLeft, worldRight, toX, toY, ppm, H, stepPx);
    }
  }

  private drawSingleSpan(
    ctx: CanvasRenderingContext2D,
    span: TerrainSpan,
    biome: PixelBiomePalette,
    worldLeft: number,
    worldRight: number,
    toX: (wx: number) => number,
    toY: (wy: number) => number,
    ppm: number,
    H: number,
    stepPx: number
  ): void {
    const xStart = Math.max(span.startX, worldLeft - 1);
    const xEnd = Math.min(span.endX, worldRight + 1);
    const pxStart = Math.floor(toX(xStart) / stepPx) * stepPx;
    const pxEnd = Math.ceil(toX(xEnd) / stepPx) * stepPx;

    for (let px = pxStart; px <= pxEnd; px += stepPx) {
      const wx = worldLeft + (px + stepPx * 0.5) / ppm;
      if (wx < span.startX || wx > span.endX) continue;
      const sample = sampleTerrain([span], wx);
      if (!sample.solid) continue;

      const topY = toY(sample.y);
      if (topY >= H + 4) continue;

      // World-locked tile coordinates so stonework NEVER swims as the camera moves!
      const worldPixX = Math.floor(wx * 16);
      const colH = H - topY + 2;

      // Base masonry fill
      ctx.fillStyle = biome.brickMid;
      ctx.fillRect(px, topY + 4, stepPx, colH);

      // Horizontal brick courses (6px tall bricks, staggered mortar seams)
      const brickH = 6;
      const courseStart = topY + 5;
      for (let by = courseStart; by < H; by += brickH) {
        const courseIdx = Math.floor((by - topY) / brickH);
        const brickIdx = Math.floor((worldPixX + (courseIdx % 2) * 7) / 14);
        const rnd = hash2(brickIdx, courseIdx + 17);

        // Recessed stone arch opening lower down on the bridge!
        const archCycle = ((worldPixX % 84) + 84) % 84;
        const archCenterDist = Math.abs(archCycle - 42);
        const archDepth = by - (topY + 24);
        const inArchCutout =
          archDepth > 0 &&
          archCenterDist < 26 &&
          (archDepth > 14 || archCenterDist * archCenterDist + (14 - archDepth) * (14 - archDepth) < 26 * 26);

        if (inArchCutout) {
          // Deep recessed dark stone shadow under arch (lets silhouette read like Dead Cells ramparts)
          ctx.fillStyle = biome.deepVoid;
          ctx.fillRect(px, by, stepPx, brickH);
          // Arch rim stone highlight
          if (Math.abs(archCenterDist - 25) <= 2 || (archDepth >= 0 && archDepth <= 4)) {
            ctx.fillStyle = biome.brickDark;
            ctx.fillRect(px, by, stepPx, 2);
          }
          continue;
        }

        // Individual hand-varied pixel bricks
        ctx.fillStyle =
          by > topY + 44
            ? biome.brickDark
            : rnd > 0.72
              ? biome.brickLight
              : rnd < 0.25
                ? biome.brickDark
                : biome.brickMid;
        ctx.fillRect(px, by, stepPx, brickH - 1);

        // Subtle top-edge highlight on lighter upper bricks
        if (rnd > 0.65 && by < topY + 34) {
          ctx.fillStyle = biome.capShadow;
          ctx.fillRect(px, by, stepPx, 1);
        }

        // Crisp 1px mortar line
        ctx.fillStyle = biome.mortar;
        ctx.fillRect(px, by + brickH - 1, stepPx, 1);
        if ((worldPixX + (courseIdx % 2) * 7) % 14 < stepPx) {
          ctx.fillRect(px, by, 1, brickH);
        }
      }

      // Decorative carved rune/trim band 14px below deck
      ctx.fillStyle = biome.mortar;
      ctx.fillRect(px, topY + 13, stepPx, 1);
      ctx.fillStyle = biome.brickDark;
      ctx.fillRect(px, topY + 14, stepPx, 3);
      if (Math.floor(worldPixX / 6) % 2 === 0) {
        ctx.fillStyle = biome.trimAccent;
        ctx.fillRect(px + 1, topY + 15, 2, 1);
      }
      ctx.fillStyle = biome.mortar;
      ctx.fillRect(px, topY + 17, stepPx, 1);

      // Crisp 4px beveled top ledge cap + 1px dark outline
      ctx.fillStyle = biome.outline;
      ctx.fillRect(px, topY - 1, stepPx, 1);
      ctx.fillStyle = biome.capLight;
      ctx.fillRect(px, topY, stepPx, 1);
      ctx.fillStyle = biome.capMid;
      ctx.fillRect(px, topY + 1, stepPx, 2);
      ctx.fillStyle = biome.capShadow;
      ctx.fillRect(px, topY + 3, stepPx, 2);

      // Organic pixel tufts / hanging moss / weathered pebbles along the ledge
      const tuftSeed = hash2(Math.floor(worldPixX / 4), 91);
      if (tuftSeed > 0.78) {
        ctx.fillStyle = biome.foliageDark;
        ctx.fillRect(px, topY + 4, 3, 3);
        ctx.fillStyle = biome.foliageLight;
        ctx.fillRect(px + 1, topY + 2, 2, 2);
      } else if (tuftSeed < 0.08) {
        // Tiny pixel grass blade / pebble sitting on top of the deck
        ctx.fillStyle = biome.foliageLight;
        ctx.fillRect(px + 1, topY - 2, 1, 2);
      }

      // Chasm cliff edge vertical 1px outline
      if (wx - span.startX < 0.28 || span.endX - wx < 0.28) {
        ctx.fillStyle = biome.outline;
        ctx.fillRect(wx - span.startX < 0.28 ? px : px + stepPx - 1, topY, 1, colH);
      }
    }
  }

  // ==========================================================================
  // 4. PIXEL-ART ARCHITECTURAL STRUCTURES, TORCHES, BANNERS & FINISH PORTAL
  // ==========================================================================
  private drawStructures(
    ctx: CanvasRenderingContext2D,
    state: RunState,
    biome: PixelBiomePalette,
    worldLeft: number,
    worldRight: number,
    toX: (wx: number) => number,
    toY: (wy: number) => number,
    ppm: number
  ): void {
    // Periodic atmospheric pixel braziers on solid ground (every 18m)
    const firstBrazier = Math.floor((worldLeft - 4) / 18) * 18;
    const bFrame = Math.floor(state.time * 8) % 3;
    const brazierSprite = this.sprites.brazier[bFrame];
    for (let bx = firstBrazier; bx <= worldRight + 4; bx += 18) {
      if (bx < 4) continue;
      const g = sampleTerrain(state.spans, bx);
      if (!g.solid) continue;
      const px = toX(bx);
      const py = toY(g.y);
      // Warm stepped torch light halo
      this.drawSoftGlow(ctx, px, py - 12, 18 + (bFrame === 1 ? 2 : 0), biome.torchMid, 0.22);
      ctx.drawImage(brazierSprite.right, px - brazierSprite.anchorX, py - brazierSprite.anchorY);
    }

    for (let i = 0; i < state.structures.length; i++) {
      const st = state.structures[i];
      if (st.shattered) continue;
      if (st.x + st.width < worldLeft - 4 || st.x > worldRight + 4) continue;
      this.drawSingleStructure(ctx, st, biome, state.time, toX, toY, ppm);
    }

    // Monumental Sanctum Finish Portal at stage end!
    if (state.mode === 'stage' && state.stageLength > 0) {
      const fx = state.stageLength;
      if (fx >= worldLeft - 6 && fx <= worldRight + 6) {
        const g = sampleTerrain(state.spans, fx);
        const px = toX(fx);
        const py = toY(g.solid ? g.y : 0);
        this.drawFinishPortal(ctx, px, py, biome, state.time);
      }
    }
  }

  private drawSingleStructure(
    ctx: CanvasRenderingContext2D,
    st: WorldStructure,
    biome: PixelBiomePalette,
    time: number,
    toX: (wx: number) => number,
    toY: (wy: number) => number,
    ppm: number
  ): void {
    const x0 = toX(st.x);
    const w = Math.max(6, Math.round(st.width * ppm));

    if (st.kind === 'platform' || st.kind === 'bridge') {
      const topY = toY(st.y + st.height);
      const h = Math.max(8, Math.round(st.height * ppm));
      const crumbleShake = st.collapseTimer && st.collapseTimer > 0 ? Math.round(Math.sin(time * 48) * 1.5) : 0;
      const py = topY + crumbleShake;

      // Crisp dark outline
      ctx.fillStyle = biome.outline;
      ctx.fillRect(x0 - 1, py - 1, w + 2, h + 2);
      // Top bevel cap
      ctx.fillStyle = biome.capLight;
      ctx.fillRect(x0, py, w, 2);
      ctx.fillStyle = biome.capMid;
      ctx.fillRect(x0, py + 2, w, 2);
      // Carved stone underside with bricks & glowing rune trim
      ctx.fillStyle = biome.brickMid;
      ctx.fillRect(x0, py + 4, w, Math.max(2, h - 4));
      ctx.fillStyle = biome.brickDark;
      ctx.fillRect(x0, py + h - 2, w, 2);
      for (let bx = x0 + 6; bx < x0 + w - 4; bx += 10) {
        ctx.fillStyle = biome.mortar;
        ctx.fillRect(bx, py + 4, 1, h - 4);
        ctx.fillStyle = biome.trimAccent;
        ctx.fillRect(bx + 3, py + 5, 3, 1);
      }
      // Hanging chains / brackets under each end of floating platform
      ctx.fillStyle = biome.outline;
      ctx.fillRect(x0 + 3, py + h + 1, 3, 4);
      ctx.fillRect(x0 + w - 6, py + h + 1, 3, 4);
      ctx.fillStyle = biome.capShadow;
      ctx.fillRect(x0 + 4, py + h + 1, 1, 3);
      ctx.fillRect(x0 + w - 5, py + h + 1, 1, 3);
    } else if (st.kind === 'arch') {
      const groundY = toY(st.y);
      const clearH = Math.round((st.clearance ?? 1.2) * ppm);
      const roofH = Math.max(14, Math.round((st.height - (st.clearance ?? 1.2)) * ppm));
      const roofTop = groundY - clearH - roofH;

      // Left & right carved stone pillars
      ctx.fillStyle = biome.outline;
      ctx.fillRect(x0 - 1, roofTop, 9, clearH + roofH);
      ctx.fillRect(x0 + w - 8, roofTop, 9, clearH + roofH);
      ctx.fillStyle = biome.brickMid;
      ctx.fillRect(x0, roofTop + 2, 7, clearH + roofH - 2);
      ctx.fillRect(x0 + w - 7, roofTop + 2, 7, clearH + roofH - 2);
      ctx.fillStyle = biome.brickLight;
      ctx.fillRect(x0 + 1, roofTop + 2, 2, clearH + roofH - 2);
      ctx.fillRect(x0 + w - 6, roofTop + 2, 2, clearH + roofH - 2);

      // Heavy lintel roof beam (player slides under!)
      ctx.fillStyle = biome.outline;
      ctx.fillRect(x0 - 3, roofTop - 1, w + 6, roofH + 2);
      ctx.fillStyle = biome.capLight;
      ctx.fillRect(x0 - 2, roofTop, w + 4, 2);
      ctx.fillStyle = biome.brickMid;
      ctx.fillRect(x0 - 2, roofTop + 2, w + 4, roofH - 4);
      ctx.fillStyle = biome.brickDark;
      ctx.fillRect(x0 - 2, roofTop + roofH - 2, w + 4, 2);
      // Glowing keystone warning trim on underside of lintel
      ctx.fillStyle = biome.trimAccent;
      for (let kx = x0 + 6; kx < x0 + w - 6; kx += 8) {
        ctx.fillRect(kx, roofTop + roofH - 4, 4, 2);
      }
    } else if (st.kind === 'barrier') {
      const baseY = toY(st.y);
      const h = Math.max(24, Math.round(st.height * ppm));
      const cx = x0 + Math.round(w * 0.5);
      // Glowing aura behind crystal barrier
      this.fillPixelCircle(ctx, cx, baseY - Math.round(h * 0.5), 14, biome.torchGlow);
      // Jagged faceted pixel crystal pillar
      ctx.fillStyle = biome.outline;
      ctx.fillRect(cx - 6, baseY - h, 12, h);
      ctx.fillRect(cx - 4, baseY - h - 4, 8, 4);
      ctx.fillRect(cx - 2, baseY - h - 7, 4, 3);
      ctx.fillStyle = biome.crystalDark;
      ctx.fillRect(cx - 5, baseY - h + 1, 10, h - 1);
      ctx.fillStyle = biome.crystalMid;
      ctx.fillRect(cx - 4, baseY - h - 2, 7, h + 1);
      ctx.fillStyle = biome.crystalLight;
      ctx.fillRect(cx - 2, baseY - h - 5, 3, h - 2);
    } else if (st.kind === 'monolith') {
      const baseY = toY(st.y);
      const h = Math.max(48, Math.round(st.height * ppm));
      ctx.fillStyle = biome.outline;
      ctx.fillRect(x0 - 1, baseY - h - 1, w + 2, h + 2);
      ctx.fillStyle = biome.brickDark;
      ctx.fillRect(x0, baseY - h, w, h);
      ctx.fillStyle = biome.brickLight;
      ctx.fillRect(x0 + 1, baseY - h, 2, h);
      // Pulsing vertical wall-kick rune strip
      const pulse = Math.sin(time * 5 + st.id) > 0;
      ctx.fillStyle = pulse ? biome.crystalLight : biome.trimAccent;
      for (let ry = baseY - h + 6; ry < baseY - 6; ry += 8) {
        ctx.fillRect(x0 + Math.floor(w * 0.5) - 1, ry, 2, 4);
      }
    } else if (st.kind === 'ribbon') {
      const endY = st.endY ?? st.y;
      const steps = Math.max(8, Math.round(st.width * 2));
      for (let s = 0; s < steps; s++) {
        const wx = st.x + (st.width * s) / steps;
        const ry = sampleRibbonY(st.x, st.y, st.width, endY, wx).y;
        const rx = toX(wx);
        const py = toY(ry);
        ctx.fillStyle = biome.outline;
        ctx.fillRect(rx, py - 1, 5, 4);
        ctx.fillStyle = biome.ribbonGlow;
        ctx.fillRect(rx, py, 5, 2);
        if ((s + Math.floor(time * 12)) % 5 === 0) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(rx + 1, py, 2, 1);
        }
      }
    } else if (st.kind === 'gate' || st.kind === 'ring') {
      const cx = x0 + Math.round(w * 0.5);
      const cy = toY(st.y + st.height * 0.5);
      const rad = Math.max(10, Math.round(st.height * ppm * 0.42));
      this.fillPixelCircle(ctx, cx, cy, rad + 4, biome.torchGlow);
      // Pixel diamond/ring portal gate
      ctx.fillStyle = st.triggered ? '#ffffff' : biome.portalRing;
      for (let a = 0; a < 16; a++) {
        const ang = (a / 16) * Math.PI * 2 + time * 1.5;
        const gx = cx + Math.round(Math.cos(ang) * (rad * 0.45));
        const gy = cy + Math.round(Math.sin(ang) * rad);
        ctx.fillRect(gx - 1, gy - 1, 2, 2);
      }
    } else if (st.kind === 'bounce') {
      const baseY = toY(st.y);
      ctx.fillStyle = biome.outline;
      ctx.fillRect(x0 - 1, baseY - 6, w + 2, 7);
      ctx.fillStyle = biome.crystalDark;
      ctx.fillRect(x0, baseY - 4, w, 4);
      ctx.fillStyle = biome.crystalLight;
      ctx.fillRect(x0 + 2, baseY - 6, w - 4, 3);
    } else if (st.kind === 'updraft') {
      const baseY = toY(st.y);
      const h = Math.round(st.height * ppm);
      const scroll = Math.floor(time * 42);
      ctx.fillStyle = biome.mistColor;
      ctx.fillRect(x0, baseY - h, w, h);
      ctx.fillStyle = biome.emberColor;
      for (let u = 0; u < 6; u++) {
        const ux = x0 + Math.floor(((u + 0.5) / 6) * w);
        const uy = baseY - ((u * 23 + scroll) % Math.max(12, h));
        ctx.fillRect(ux, uy, 1, 7);
      }
    } else if (st.kind === 'banner') {
      const baseY = toY(st.y);
      const h = 34;
      const sway = Math.round(Math.sin(time * 4.5 + st.x) * 2 + (st.ripple ?? 0) * 3);
      // Wooden/iron pole
      ctx.fillStyle = biome.outline;
      ctx.fillRect(x0 - 1, baseY - h - 2, 3, h + 2);
      ctx.fillStyle = biome.capLight;
      ctx.fillRect(x0, baseY - h - 2, 1, h + 2);
      // Swaying crimson silk banner pennant
      for (let by = 0; by < 18; by++) {
        const bw = by > 13 ? 18 - by : 6;
        const ox = Math.round((by / 18) * sway);
        ctx.fillStyle = '#120917';
        ctx.fillRect(x0 + 1 + ox, baseY - h + 2 + by, bw + 2, 1);
        ctx.fillStyle = by % 6 === 0 ? '#ffe08a' : '#d62849';
        ctx.fillRect(x0 + 2 + ox, baseY - h + 2 + by, bw, 1);
      }
    } else if (st.kind === 'boulder') {
      const cx = toX(st.x + st.width * 0.5);
      const cy = toY(st.y + st.height * 0.5);
      const r = Math.max(8, Math.round(st.width * ppm * 0.45));
      this.fillPixelCircle(ctx, cx, cy, r + 1, biome.outline);
      this.fillPixelCircle(ctx, cx, cy, r, biome.brickMid);
      this.fillPixelCircle(ctx, cx - 2, cy - 2, Math.max(3, r - 3), biome.capShadow);
      ctx.fillStyle = biome.capLight;
      ctx.fillRect(cx - 3, cy - 4, 3, 2);
    } else if (st.kind === 'hazard') {
      const baseY = toY(st.y);
      ctx.fillStyle = biome.outline;
      for (let sx = x0; sx < x0 + w; sx += 5) {
        ctx.fillRect(sx, baseY - 3, 5, 3);
        ctx.fillRect(sx + 1, baseY - 7, 3, 4);
        ctx.fillRect(sx + 2, baseY - 9, 1, 2);
        ctx.fillStyle = '#ff4262';
        ctx.fillRect(sx + 2, baseY - 8, 1, 4);
        ctx.fillStyle = biome.outline;
      }
    }
  }

  private drawFinishPortal(
    ctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    biome: PixelBiomePalette,
    time: number
  ): void {
    // Monumental pixel-art stone Sanctum Archway + swirling portal energy
    this.fillPixelCircle(ctx, px, py - 28, 32, biome.torchGlow);
    // Outer stone pillars
    ctx.fillStyle = biome.outline;
    ctx.fillRect(px - 22, py - 56, 9, 56);
    ctx.fillRect(px + 13, py - 56, 9, 56);
    ctx.fillRect(px - 26, py - 64, 52, 10);
    ctx.fillStyle = biome.brickMid;
    ctx.fillRect(px - 21, py - 55, 7, 55);
    ctx.fillRect(px + 14, py - 55, 7, 55);
    ctx.fillRect(px - 25, py - 63, 50, 8);
    ctx.fillStyle = biome.capLight;
    ctx.fillRect(px - 25, py - 63, 50, 2);

    // Swirling energy core
    const pulse = Math.round(Math.sin(time * 5) * 2);
    this.fillPixelCircle(ctx, px, py - 28, 14 + pulse, biome.portalRing);
    this.fillPixelCircle(ctx, px, py - 28, 9, biome.portalCore);
  }

  // ==========================================================================
  // 5. LIGHT SHARDS
  // ==========================================================================
  private drawShards(
    ctx: CanvasRenderingContext2D,
    state: RunState,
    biome: PixelBiomePalette,
    worldLeft: number,
    worldRight: number,
    toX: (wx: number) => number,
    toY: (wy: number) => number
  ): void {
    const sFrame = Math.floor(state.time * 6) % 2;
    const sp = this.sprites.shard[sFrame];
    for (let i = 0; i < state.shards.length; i++) {
      const sh = state.shards[i];
      if (sh.collected || sh.x < worldLeft - 2 || sh.x > worldRight + 2) continue;
      const px = toX(sh.x);
      const py = toY(sh.y) + Math.round(Math.sin(state.time * 4.2 + sh.phase) * 2.5);
      this.fillPixelCircle(ctx, px, py, 7, biome.torchGlow);
      ctx.drawImage(sp.right, px - sp.anchorX, py - sp.anchorY);
    }
  }

  // ==========================================================================
  // 6. ENEMIES, STAGE GUARDIAN BOSSES & PLASMA ORBS
  // ==========================================================================
  private drawEnemiesAndOrbs(
    ctx: CanvasRenderingContext2D,
    state: RunState,
    biome: PixelBiomePalette,
    worldLeft: number,
    worldRight: number,
    toX: (wx: number) => number,
    toY: (wy: number) => number
  ): void {
    for (let i = 0; i < state.enemies.length; i++) {
      const e = state.enemies[i];
      const isDying = !e.alive && (e.deathTimer ?? 0) > 0;
      if ((!e.alive && !isDying) || e.x < worldLeft - 4 || e.x > worldRight + 6) continue;

      const px = toX(e.x);
      const py = toY(e.y);
      const isBoss = Boolean(e.isBoss);
      const maxHp = e.maxHp ?? (isBoss ? 180 : 25);
      const hp = e.hp ?? maxHp;
      const enraged = isBoss && hp <= maxHp * 0.5;
      const hitFlash = (e.hitFlashTimer ?? 0) > 0;
      const tele = Math.min(1, e.telegraphTimer);

      const frame = Math.floor(state.time * (e.kind === 'scarab' ? 10 : 5) + e.phase) % 2;
      let sprite: CompiledSprite;
      let scale = 1;
      let yHover = 0;

      if (e.kind === 'drone') {
        sprite = this.sprites.drone[frame];
        yHover = Math.round(Math.sin(state.time * 4 + e.phase) * 2);
      } else if (e.kind === 'scarab') {
        sprite = this.sprites.scarab[frame];
      } else {
        sprite = this.sprites.golem[frame];
        scale = isBoss ? 2 : 1;
        yHover = Math.round(Math.sin(state.time * (enraged ? 4.5 : 2.6) + e.phase) * 3);
      }

      // Ground contact shadow for grounded enemies
      if (e.kind === 'scarab' && !isDying) {
        ctx.fillStyle = 'rgba(8, 5, 16, 0.55)';
        ctx.fillRect(px - 8, py - 1, 16, 2);
      }

      // Boss enraged / telegraph aura
      if (isBoss && !isDying) {
        this.fillPixelCircle(
          ctx,
          px,
          py - 18 * scale + yHover,
          26 + Math.round(Math.sin(state.time * 8) * 3),
          enraged ? 'rgba(255, 59, 92, 0.28)' : biome.torchGlow
        );
      } else if (tele > 0.35 && !isDying) {
        this.fillPixelCircle(ctx, px, py - 8 + yHover, 12, 'rgba(255, 140, 66, 0.32)');
      }

      // Source sprites face left for scarab/drone/golem; flip if facing right
      const faceRight = (e.facing ?? -1) > 0;
      const img = hitFlash
        ? faceRight
          ? sprite.flashRight
          : sprite.flashLeft
        : faceRight
          ? sprite.right
          : sprite.left;

      ctx.save();
      if (isDying) {
        const dtFrac = Math.max(0, Math.min(1, (e.deathTimer ?? 0) / 0.42));
        ctx.globalAlpha = dtFrac;
        ctx.translate(px, py - 8);
        ctx.rotate((1 - dtFrac) * 4.5 * ((e.knockbackVx ?? 1) >= 0 ? 1 : -1));
        ctx.drawImage(
          sprite.flashRight,
          -sprite.anchorX * scale,
          -sprite.anchorY * scale,
          sprite.w * scale,
          sprite.h * scale
        );
      } else {
        const dx = px - sprite.anchorX * scale;
        const dy = py - sprite.anchorY * scale + yHover;
        ctx.drawImage(img, dx, dy, sprite.w * scale, sprite.h * scale);
      }
      ctx.restore();

      // Crisp 1px-outlined floating pixel HP bar for damaged non-boss multi-hit enemies
      if (!isDying && !isBoss && maxHp > 25 && (hp < maxHp || tele > 0.3)) {
        const bw = 20;
        const bx = px - Math.floor(bw * 0.5);
        const by = py - sprite.h * scale - 6 + yHover;
        const fillW = Math.max(1, Math.round((hp / maxHp) * bw));
        ctx.fillStyle = '#0a0712';
        ctx.fillRect(bx - 1, by - 1, bw + 2, 4);
        ctx.fillStyle = hitFlash ? '#fff4c2' : '#ff3b5c';
        ctx.fillRect(bx, by, fillW, 2);
      }
    }

    // Plasma Energy Orbs
    for (let i = 0; i < state.orbs.length; i++) {
      const o = state.orbs[i];
      if (!o.active) continue;
      const ox = toX(o.x);
      const oy = toY(o.y);
      const col = o.parried ? '#6ef3ff' : '#ff4268';
      this.fillPixelCircle(ctx, ox, oy, 9, o.parried ? 'rgba(110, 243, 255, 0.30)' : 'rgba(255, 66, 104, 0.32)');
      this.fillPixelCircle(ctx, ox, oy, 4, col);
      this.fillPixelCircle(ctx, ox, oy, 2, '#ffffff');
    }
  }

  // ==========================================================================
  // 7. HERO RONIN, CRIMSON PIXEL SCARF & SHADOW DASH AFTERIMAGES
  // ==========================================================================
  private drawHero(
    ctx: CanvasRenderingContext2D,
    state: RunState,
    biome: PixelBiomePalette,
    toX: (wx: number) => number,
    toY: (wy: number) => number
  ): void {
    const r = state.runner;
    const facingRight = (r.facing || 1) >= 0;

    // 1. Shadow Dash cyan-violet pixel silhouette afterimages
    if (state.afterimages) {
      for (let i = 0; i < state.afterimages.length; i++) {
        const a = state.afterimages[i];
        if (!a.active) continue;
        const alpha = Math.max(0, Math.min(0.6, (a.life / a.maxLife) * 0.55));
        const ax = toX(a.x);
        const ay = toY(a.y);
        const ghostSp = this.sprites.heroRun[0];
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.drawImage(
          facingRight ? ghostSp.flashRight : ghostSp.flashLeft,
          ax - ghostSp.anchorX,
          ay - ghostSp.anchorY
        );
        ctx.restore();
      }
    }

    // 2. Flowing Crimson Pixel Scarf (2-pass: dark outline first, vivid crimson core on top!)
    if (state.scarf.length > 1) {
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < state.scarf.length - 1; i++) {
          const n0 = state.scarf[i];
          const n1 = state.scarf[i + 1];
          const x0 = toX(n0.x);
          const y0 = toY(n0.y);
          const x1 = toX(n1.x);
          const y1 = toY(n1.y);
          const steps = Math.max(1, Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)));
          const thick = i < 4 ? 3 : 2;
          for (let s = 0; s <= steps; s++) {
            const t = s / steps;
            const sx = Math.round(x0 + (x1 - x0) * t);
            const sy = Math.round(y0 + (y1 - y0) * t);
            if (pass === 0) {
              ctx.fillStyle = '#12081c';
              ctx.fillRect(sx - 1, sy - 1, thick + 2, thick + 2);
            } else {
              ctx.fillStyle = i % 3 === 0 ? '#ff5777' : '#d92347';
              ctx.fillRect(sx, sy, thick, thick);
            }
          }
        }
      }
    }

    // 3. Pick exact hero animation frame
    let sprite: CompiledSprite;
    if (r.slashTimer > 0) {
      sprite = this.sprites.heroSlash;
    } else if (r.sliding || r.dashing) {
      sprite = this.sprites.heroSlide;
    } else if (!r.grounded) {
      sprite = r.vy > 1.2 ? this.sprites.heroJump : this.sprites.heroFall;
    } else if (Math.abs(r.vx) > 0.8) {
      const runIdx = Math.floor(r.runPhase * 1.6) % 4;
      sprite = this.sprites.heroRun[runIdx];
    } else {
      const idleIdx = Math.floor(state.time * 2.4) % 2;
      sprite = this.sprites.heroIdle[idleIdx];
    }

    const hx = toX(r.x);
    const hy = toY(r.y);

    // Subtle ground contact shadow
    if (r.grounded) {
      ctx.fillStyle = 'rgba(8, 5, 16, 0.55)';
      ctx.fillRect(hx - 6, hy - 1, 12, 2);
    }

    // Soft stepped golden/cyan aura around hero
    this.drawSoftGlow(
      ctx,
      hx + (facingRight ? 4 : -4),
      hy - 12,
      r.dashing ? 18 : 13,
      r.dashing ? '#6ef3ff' : biome.torchMid,
      r.dashing ? 0.24 : 0.14
    );

    // Blink on i-frames (unless dashing)
    const invulnBlink = r.invulnTimer > 0 && !r.dashing && Math.floor(state.time * 24) % 2 === 0;
    const img = invulnBlink
      ? facingRight
        ? sprite.flashRight
        : sprite.flashLeft
      : facingRight
        ? sprite.right
        : sprite.left;

    ctx.save();
    if (Math.abs(r.spinAngle) > 0.1) {
      ctx.translate(hx, hy - 11);
      ctx.rotate(-r.spinAngle * (facingRight ? 1 : -1));
      ctx.drawImage(img, -sprite.anchorX, -sprite.anchorY + 11);
    } else {
      ctx.drawImage(img, hx - sprite.anchorX, hy - sprite.anchorY);
    }
    ctx.restore();
  }

  // ==========================================================================
  // 8. SWEEPING PIXEL-ART KATANA SLASH ARCS & SHOCKWAVES
  // ==========================================================================
  private drawSlashes(
    ctx: CanvasRenderingContext2D,
    state: RunState,
    toX: (wx: number) => number,
    toY: (wy: number) => number,
    ppm: number
  ): void {
    for (let i = 0; i < state.slashes.length; i++) {
      const s = state.slashes[i];
      if (!s.active) continue;
      const k = s.life / s.maxLife;
      const sx = toX(s.x);
      const sy = toY(s.y);
      const rad = Math.max(10, Math.round(s.radius * ppm * 0.55));

      ctx.save();
      ctx.globalAlpha = Math.min(1, k * 1.4);
      if (s.kind === 'slash') {
        // Crisp stepped pixel-art crescent smear arc (Katana ZERO style!)
        const dir = Math.cos(s.angle) >= 0 ? 1 : -1;
        const startA = dir > 0 ? -1.15 : Math.PI - 1.15;
        const endA = dir > 0 ? 1.05 : Math.PI + 1.05;
        for (let step = 0; step <= 18; step++) {
          const t = step / 18;
          const a = startA + (endA - startA) * t;
          const thickness = Math.round(Math.sin(t * Math.PI) * 5 * k + 1);
          const ax = sx + Math.round(Math.cos(a) * rad);
          const ay = sy + Math.round(Math.sin(a) * rad * 0.72);
          ctx.fillStyle = s.color;
          ctx.fillRect(ax - Math.floor(thickness * 0.5), ay - Math.floor(thickness * 0.5), thickness, thickness);
          if (thickness >= 3) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(ax, ay, Math.max(1, thickness - 2), Math.max(1, thickness - 2));
          }
        }
      } else {
        // Crisp expanding pixel parry / slam ring
        const curR = Math.round(rad * (0.5 + (1 - k) * 0.9));
        ctx.fillStyle = s.color;
        for (let a = 0; a < 24; a++) {
          const ang = (a / 24) * Math.PI * 2;
          const rx = sx + Math.round(Math.cos(ang) * curR);
          const ry = sy + Math.round(Math.sin(ang) * curR * (s.kind === 'slam' ? 0.35 : 1));
          ctx.fillRect(rx - 1, ry - 1, 2, 2);
        }
      }
      ctx.restore();
    }
  }

  // ==========================================================================
  // 9. PIXEL PARTICLES & FOREGROUND ATMOSPHERIC EMBERS
  // ==========================================================================
  private drawParticles(
    ctx: CanvasRenderingContext2D,
    state: RunState,
    biome: PixelBiomePalette,
    toX: (wx: number) => number,
    toY: (wy: number) => number,
    W: number,
    H: number
  ): void {
    for (let i = 0; i < state.particles.length; i++) {
      const p = state.particles[i];
      if (!p.active) continue;
      const px = toX(p.x);
      const py = toY(p.y);
      if (px < -16 || px > W + 16 || py < -16 || py > H + 16) continue;
      const k = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = Math.min(1, k * 1.15);
      ctx.fillStyle = p.color;
      if (p.kind === 'ring') {
        const ringR = Math.max(3, Math.round(p.size * 14 * (1 - k * 0.65)));
        for (let a = 0; a < 16; a++) {
          const ang = (a / 16) * Math.PI * 2;
          ctx.fillRect(px + Math.round(Math.cos(ang) * ringR), py + Math.round(Math.sin(ang) * ringR), 1, 1);
        }
      } else {
        const sz = Math.max(1, Math.min(3, Math.round(p.size * 6 * k)));
        ctx.fillRect(px, py, sz, sz);
      }
      ctx.restore();
    }

    // Drifting foreground pixel embers / fireflies for rich indie atmosphere
    for (let e = 0; e < 24; e++) {
      const speed = 10 + (e % 5) * 6;
      const ex = (((Math.floor(hash2(e, 7) * W - state.time * speed - state.camera.x * 16)) % W) + W) % W;
      const ey =
        (((Math.floor(hash2(e, 19) * H - state.time * (4 + (e % 3) * 3) + Math.sin(state.time * 2 + e) * 6)) % H) +
          H) %
        H;
      ctx.fillStyle = e % 3 === 0 ? '#ffffff' : biome.emberColor;
      ctx.fillRect(ex, ey, e % 5 === 0 ? 2 : 1, 1);
    }
  }

  private drawAtmospherePass(
    ctx: CanvasRenderingContext2D,
    state: RunState,
    biome: PixelBiomePalette,
    W: number,
    H: number
  ): void {
    // Subtle light pulse flash on shard pickup / parry / kill
    if (state.lightPulse > 0.05) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.22, state.lightPulse * 0.25);
      ctx.fillStyle = biome.sunCore;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    // Crisp subtle top/bottom pixel cinematic vignette bars
    ctx.fillStyle = 'rgba(6, 4, 14, 0.22)';
    ctx.fillRect(0, 0, W, 12);
    ctx.fillRect(0, H - 14, W, 14);
  }

  dispose(): void {
    // Pure 2D canvas — nothing to release!
  }
}
