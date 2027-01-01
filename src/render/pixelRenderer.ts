import type { RunState, TerrainSpan, WorldStructure } from '../core/types.ts';
import { sampleRibbonY, sampleTerrain } from '../world/terrain.ts';
import { getViewportMetrics } from './camera.ts';
import { PIXEL_BIOMES, type PixelBiomePalette } from './pixelPalettes.ts';
import { getPixelSprites, type CompiledSprite, type PixelSpriteLibrary } from './pixelSprites.ts';

// 384x216 (exact 16:9, integer 5x scale to 1080p) for bold Dead Cells / Katana ZERO pixel presence
const INTERNAL_H = 216;

function hash2(x: number, y: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function lerpColor(a: string, b: string, t: number): string {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return `rgb(${r},${g},${bl})`;
}

/**
 * Pure 2D Handcrafted Pixel-Art Renderer (384x216 native pixel grid).
 * - Smooth atmospheric pixel sky + volumetric sunbeams + multi-tiered pixel clouds
 * - 4-layer parallax mountains, ruined citadels, stained-glass spires & waterfalls
 * - Crisp 2px-stepped autotiled stone masonry with recessed keystone arches & hanging ivy
 * - Independently slope-grounded stone porticos (never floating!), brick-textured lintels
 * - Neck-anchored crimson pixel scarf, animated ronin, enemies, Bosses & soft stepped lighting
 */
export class PixelArtRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly sprites: PixelSpriteLibrary;
  private width = 384;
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
    this.width = Math.max(300, Math.min(520, Math.round(INTERNAL_H * aspect)));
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

    const shakePx = state.camera.shake * 4.5;
    const shakeX = shakePx > 0.2 ? Math.round(Math.sin(state.time * 62) * shakePx) : 0;
    const shakeY = shakePx > 0.2 ? Math.round(Math.cos(state.time * 54) * shakePx * 0.75) : 0;

    const metrics = getViewportMetrics(state.camera, W, H);
    const ppm = metrics.ppm;
    const toX = (wx: number): number => Math.round((wx - metrics.worldLeft) * ppm) + shakeX;
    const toY = (wy: number): number => Math.round((metrics.worldTop - wy) * ppm) + shakeY;

    // 1. Rich Atmospheric Pixel Sky + Volumetric Sunbeams + Layered Pixel Clouds
    this.drawSky(ctx, W, H, biome, state.time, state.camera.x);

    // 2. 4-Layer Pixel Parallax (Far Peaks, Distant Spires, Mid Aqueducts/Waterfalls, Atmospheric Haze)
    this.drawParallaxWorld(ctx, W, H, biome, state.camera.x, state.camera.y, state.time);

    // 3. Crisp 2px-Stepped Autotiled Stone Viaducts & Recessed Keystone Arches
    this.drawTerrainSpans(ctx, state, biome, metrics.worldLeft, metrics.worldRight, toX, toY, ppm);

    // 4. Grounded Stone Porticos, Sculpted Platforms, Banners, Braziers & Finish Portal
    this.drawStructures(ctx, state, biome, metrics.worldLeft, metrics.worldRight, toX, toY, ppm);

    // 5. Shimmering Light Shards
    this.drawShards(ctx, state, biome, metrics.worldLeft, metrics.worldRight, toX, toY);

    // 6. Enemies, Stage Guardian Bosses & Plasma Orbs
    this.drawEnemiesAndOrbs(ctx, state, biome, metrics.worldLeft, metrics.worldRight, toX, toY);

    // 7. Hero Ronin, Neck-Anchored Crimson Pixel Scarf & Shadow Dash Afterimages
    this.drawHero(ctx, state, biome, toX, toY);

    // 8. Sweeping Pixel Katana Slash Arcs & Shockwave Rings
    this.drawSlashes(ctx, state, toX, toY, ppm);

    // 9. Crisp 1-3px Pixel Particles & Drifting Atmospheric Embers
    this.drawParticles(ctx, state, biome, toX, toY, W, H);

    // 10. Subtle Impact Light Pulse & Cinematic Framing
    this.drawAtmospherePass(ctx, state, biome, W, H);
  }

  // ==========================================================================
  // 1. SMOOTH ATMOSPHERIC PIXEL SKY, VOLUMETRIC SUNBEAMS & LAYERED CLOUDS
  // ==========================================================================
  private drawSky(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    biome: PixelBiomePalette,
    time: number,
    camX: number
  ): void {
    // 18-step smooth pixel-art gradient (zero ugly horizontal scanline stripes!)
    const stops = biome.sky;
    const steps = 18;
    const stripH = Math.ceil(H / steps);
    for (let s = 0; s < steps; s++) {
      const t = s / (steps - 1);
      const scaled = t * (stops.length - 1);
      const idx = Math.min(stops.length - 2, Math.floor(scaled));
      const frac = scaled - idx;
      ctx.fillStyle = lerpColor(stops[idx], stops[idx + 1], frac);
      ctx.fillRect(0, s * stripH, W, stripH + 1);
    }

    // Twinkling pixel stars in upper sky
    if (biome.hasStars) {
      for (let i = 0; i < 48; i++) {
        const sx = Math.floor(hash2(i, 11) * W);
        const sy = Math.floor(hash2(i, 23) * (H * 0.48));
        const twinkle = Math.sin(time * (2.0 + (i % 4)) + i * 1.7);
        if (twinkle > -0.25) {
          ctx.fillStyle = twinkle > 0.65 ? '#ffffff' : biome.sunHalo;
          ctx.fillRect(sx, sy, 1, 1);
          if (i % 9 === 0 && twinkle > 0.72) {
            ctx.fillRect(sx - 1, sy, 3, 1);
            ctx.fillRect(sx, sy - 1, 1, 3);
          }
        }
      }
    }

    // Celestial Sun / Moon with soft concentric stepped glow
    const sunX = Math.round(W * 0.64 - ((camX * 0.08) % 20));
    const sunY = Math.round(H * biome.sunYFrac);
    this.drawSoftGlow(ctx, sunX, sunY, 38, biome.sunHalo, 0.24);
    this.fillPixelCircle(ctx, sunX, sunY, 12, biome.sunHalo);
    this.fillPixelCircle(ctx, sunX, sunY, 9, biome.sunCore);

    // Subtle diagonal volumetric pixel sunbeams from the sun/moon
    ctx.save();
    ctx.globalAlpha = 0.06;
    ctx.fillStyle = biome.sunCore;
    for (let b = 0; b < 3; b++) {
      const bx = sunX - 38 + b * 34;
      ctx.beginPath();
      ctx.moveTo(bx, 0);
      ctx.lineTo(bx + 18, 0);
      ctx.lineTo(bx - 42, H);
      ctx.lineTo(bx - 64, H);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Organic multi-tiered pixel cloud puffs (never flat pancakes!)
    const cloudOffset = Math.floor(camX * 0.45 + time * 1.8);
    for (let c = 0; c < 6; c++) {
      const spanW = W + 110;
      const cx = (((c * 88 - cloudOffset) % spanW) + spanW) % spanW - 55;
      const cy = 18 + (c % 3) * 14 + Math.floor(hash2(c, 5) * 6);
      this.drawPixelCloud(ctx, cx, cy, 18 + (c % 3) * 7, biome);
    }
  }

  private drawPixelCloud(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    biome: PixelBiomePalette
  ): void {
    // Soft underside shadow
    ctx.fillStyle = biome.cloudShadow;
    ctx.fillRect(x + 2, y + 6, w + 8, 4);
    // Main cloud body with rounded organic puffs
    ctx.fillStyle = biome.cloudMid;
    ctx.fillRect(x, y + 3, w + 12, 5);
    ctx.fillRect(x + 4, y, w + 2, 4);
    ctx.fillRect(x + Math.floor(w * 0.3), y - 3, Math.floor(w * 0.55), 4);
    // Sunlit top rim
    ctx.fillStyle = biome.cloudLight;
    ctx.fillRect(x + 5, y, w, 2);
    ctx.fillRect(x + Math.floor(w * 0.35), y - 3, Math.floor(w * 0.45), 2);
    ctx.fillRect(x + 2, y + 3, 5, 1);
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
    maxAlpha = 0.18
  ): void {
    ctx.save();
    ctx.globalAlpha = maxAlpha * 0.30;
    this.fillPixelCircle(ctx, cx, cy, r, hexColor);
    ctx.globalAlpha = maxAlpha * 0.50;
    this.fillPixelCircle(ctx, cx, cy, Math.max(2, Math.round(r * 0.66)), hexColor);
    ctx.globalAlpha = maxAlpha;
    this.fillPixelCircle(ctx, cx, cy, Math.max(1, Math.round(r * 0.36)), hexColor);
    ctx.restore();
  }

  // ==========================================================================
  // 2. 4-LAYER PIXEL PARALLAX MOUNTAINS, RUINED CITADELS & WATERFALLS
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
    const horizonY = Math.round(H * 0.60 + Math.max(-14, Math.min(14, camY * 0.9)));

    // Layer A: Far jagged mountain range (0.08x parallax) with sunlit rim
    const farShift = Math.floor(camX * 1.1);
    for (let x = 0; x < W; x += 2) {
      const wx = x + farShift;
      const ridge =
        Math.sin(wx * 0.020) * 20 +
        Math.sin(wx * 0.052 + 1.4) * 10 +
        Math.cos(wx * 0.011) * 12;
      const topY = Math.round(horizonY - 22 - Math.max(-10, ridge));
      ctx.fillStyle = biome.farMountain;
      ctx.fillRect(x, topY, 2, H - topY);
      if (Math.sin(wx * 0.020 + 0.35) > 0.15) {
        ctx.fillStyle = biome.farHighlight;
        ctx.fillRect(x, topY, 2, 2);
      }
    }

    // Layer B: Mid-ground ruined aqueducts, cathedral spires, domes & waterfalls (0.22x)
    const midShift = Math.floor(camX * 3.4);
    const tileSpan = 112;
    const startTile = Math.floor((midShift - 56) / tileSpan);
    const endTile = Math.ceil((midShift + W + 56) / tileSpan);

    for (let t = startTile; t <= endTile; t++) {
      const bx = t * tileSpan - midShift;
      const kind = ((t % 3) + 3) % 3;
      const baseY = horizonY + 10;

      ctx.fillStyle = biome.midRuins;
      if (kind === 0) {
        // Ruined Aqueduct with arched bays + waterfalls in Sanctum
        ctx.fillRect(bx, baseY - 32, tileSpan, 6);
        ctx.fillStyle = biome.farHighlight;
        ctx.fillRect(bx, baseY - 33, tileSpan, 1);
        ctx.fillStyle = biome.midRuins;
        for (let a = 0; a < 4; a++) {
          const px = bx + a * 28;
          ctx.fillRect(px, baseY - 26, 7, H - (baseY - 26));
          ctx.fillRect(px + 7, baseY - 26, 3, 3);
          ctx.fillRect(px + 18, baseY - 26, 3, 3);
          if (biome.hasWaterfalls && a === 1) {
            this.drawPixelWaterfall(ctx, px + 9, baseY - 26, 8, H - (baseY - 26), biome, time);
          }
        }
      } else if (kind === 1) {
        // Gothic Watchtower Spire with arched glowing windows
        const tx = bx + 30;
        ctx.fillRect(tx, baseY - 58, 24, H - (baseY - 58));
        ctx.fillRect(tx - 3, baseY - 62, 30, 4);
        ctx.fillRect(tx + 3, baseY - 70, 18, 8);
        ctx.fillRect(tx + 8, baseY - 79, 8, 9);
        ctx.fillRect(tx + 11, baseY - 86, 2, 7);
        ctx.fillStyle = biome.farHighlight;
        ctx.fillRect(tx - 3, baseY - 62, 30, 1);
        ctx.fillStyle = biome.midWindow;
        ctx.fillRect(tx + 6, baseY - 52, 3, 5);
        ctx.fillRect(tx + 15, baseY - 52, 3, 5);
        ctx.fillRect(tx + 10, baseY - 37, 4, 7);
      } else {
        // Ancient Stepped Temple Dome
        const dx = bx + 18;
        ctx.fillRect(dx, baseY - 36, 56, H - (baseY - 36));
        ctx.fillRect(dx + 6, baseY - 44, 44, 8);
        ctx.fillRect(dx + 14, baseY - 52, 28, 8);
        ctx.fillRect(dx + 22, baseY - 57, 12, 5);
        ctx.fillRect(dx + 27, baseY - 63, 2, 6);
        ctx.fillStyle = biome.midWindow;
        for (let w = 0; w < 3; w++) {
          ctx.fillRect(dx + 11 + w * 15, baseY - 28, 3, 6);
        }
      }
    }

    // Soft atmospheric depth mist separating background from playable foreground
    ctx.fillStyle = biome.mistColor;
    ctx.fillRect(0, horizonY - 4, W, 28);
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
    const scroll = Math.floor(time * 24);
    for (let fy = 0; fy < h; fy += 5) {
      const sy = y + ((fy + scroll) % h);
      ctx.fillRect(x + 1, sy, 2, 3);
      ctx.fillRect(x + w - 3, y + ((fy + scroll + 2) % h), 1, 2);
    }
  }

  // ==========================================================================
  // 3. CRISP 2PX-STEPPED AUTOTILED STONE VIADUCTS & RECESSED KEYSTONE ARCHES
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
    const stepPx = 2; // Crisp 2px strips keep slopes smooth and masonry razor-sharp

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

      const worldPixX = Math.floor(wx * 14);
      const colH = H - topY + 2;

      // Base stone masonry fill
      ctx.fillStyle = biome.brickMid;
      ctx.fillRect(px, topY + 4, stepPx, colH);

      // World-locked staggered pixel brick courses (6px tall bricks)
      const brickH = 6;
      const courseStart = topY + 5;
      for (let by = courseStart; by < H; by += brickH) {
        const courseIdx = Math.floor((by - topY) / brickH);
        const shiftX = worldPixX + (courseIdx % 2) * 6;
        const brickIdx = Math.floor(shiftX / 12);
        const rnd = hash2(brickIdx, courseIdx + 17);

        // Recessed viaduct arch bay with shadowed inner back-wall (never flat pitch-black void!)
        const archCycle = ((worldPixX % 76) + 76) % 76;
        const archCenterDist = Math.abs(archCycle - 38);
        const archDepth = by - (topY + 22);
        const archRadius = 22;
        const archCrownY = 12;
        const distSq = archCenterDist * archCenterDist + Math.max(0, archCrownY - archDepth) ** 2;
        const inArch = archDepth > 0 && archCenterDist < archRadius && (archDepth >= archCrownY || distSq < archRadius * archRadius);
        const isArchRim =
          archDepth >= -3 &&
          archCenterDist <= archRadius + 3 &&
          !inArch &&
          (archDepth >= archCrownY || distSq <= (archRadius + 4) * (archRadius + 4));

        if (inArch) {
          // Recessed shadowed back-wall bricks (atmospheric depth instead of flat black hole)
          ctx.fillStyle = biome.deepVoid;
          ctx.fillRect(px, by, stepPx, brickH);
          // Subtle recessed distant pillar/brick hint inside the arch
          if (archCenterDist < 4 || (courseIdx % 2 === 0 && rnd > 0.6)) {
            ctx.fillStyle = biome.mortar;
            ctx.fillRect(px, by, stepPx, brickH - 1);
          }
          continue;
        }

        if (isArchRim) {
          // Carved voussoir arch rim stones!
          ctx.fillStyle = archCenterDist < 4 ? biome.capMid : biome.brickLight;
          ctx.fillRect(px, by, stepPx, brickH - 1);
          ctx.fillStyle = biome.outline;
          ctx.fillRect(px, by + brickH - 1, stepPx, 1);
          continue;
        }

        // Hand-varied pixel bricks
        ctx.fillStyle =
          by > topY + 42
            ? biome.brickDark
            : rnd > 0.72
              ? biome.brickLight
              : rnd < 0.24
                ? biome.brickDark
                : biome.brickMid;
        ctx.fillRect(px, by, stepPx, brickH - 1);

        if (rnd > 0.66 && by < topY + 30) {
          ctx.fillStyle = biome.capShadow;
          ctx.fillRect(px, by, stepPx, 1);
        }

        // Crisp 1px mortar lines
        ctx.fillStyle = biome.mortar;
        ctx.fillRect(px, by + brickH - 1, stepPx, 1);
        if (((shiftX % 12) + 12) % 12 < stepPx) {
          ctx.fillRect(px, by, 1, brickH);
        }
      }

      // Carved ornamental trim frieze 13px below deck
      ctx.fillStyle = biome.mortar;
      ctx.fillRect(px, topY + 12, stepPx, 1);
      ctx.fillStyle = biome.brickDark;
      ctx.fillRect(px, topY + 13, stepPx, 3);
      if (Math.floor(worldPixX / 5) % 2 === 0) {
        ctx.fillStyle = biome.trimAccent;
        ctx.fillRect(px, topY + 14, 2, 1);
      }
      ctx.fillStyle = biome.mortar;
      ctx.fillRect(px, topY + 16, stepPx, 1);

      // Crisp 4px beveled top flagstone deck + 1px dark outline
      ctx.fillStyle = biome.outline;
      ctx.fillRect(px, topY - 1, stepPx, 1);
      ctx.fillStyle = biome.capLight;
      ctx.fillRect(px, topY, stepPx, 1);
      ctx.fillStyle = biome.capMid;
      ctx.fillRect(px, topY + 1, stepPx, 2);
      ctx.fillStyle = biome.capShadow;
      ctx.fillRect(px, topY + 3, stepPx, 2);

      // Hanging moss / sandstone tufts & tiny surface pebbles
      const tuftSeed = hash2(Math.floor(worldPixX / 3), 91);
      if (tuftSeed > 0.82) {
        ctx.fillStyle = biome.foliageDark;
        ctx.fillRect(px, topY + 4, 2, 3);
        ctx.fillStyle = biome.foliageLight;
        ctx.fillRect(px, topY + 2, 2, 2);
      } else if (tuftSeed < 0.06) {
        ctx.fillStyle = biome.foliageLight;
        ctx.fillRect(px, topY - 2, 1, 2);
      }

      // Chasm cliff vertical 1px outline
      if (wx - span.startX < 0.22 || span.endX - wx < 0.22) {
        ctx.fillStyle = biome.outline;
        ctx.fillRect(wx - span.startX < 0.22 ? px : px + stepPx - 1, topY, 1, colH);
      }
    }
  }

  // ==========================================================================
  // 4. GROUNDED STONE PORTICOS, SCULPTED PLATFORMS, BRAZIERS & FINISH PORTAL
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
    // Periodic atmospheric pixel braziers — SKIP inside arches, barriers, monoliths, or bounce pads!
    const firstBrazier = Math.floor((worldLeft - 4) / 18) * 18;
    const bFrame = Math.floor(state.time * 8) % 3;
    const brazierSprite = this.sprites.brazier[bFrame];
    for (let bx = firstBrazier; bx <= worldRight + 4; bx += 18) {
      if (bx < 4) continue;
      const g = sampleTerrain(state.spans, bx);
      if (!g.solid) continue;
      const blocked = state.structures.some(
        (st) =>
          !st.shattered &&
          (st.kind === 'arch' || st.kind === 'barrier' || st.kind === 'monolith' || st.kind === 'bounce') &&
          bx >= st.x - 1.5 &&
          bx <= st.x + st.width + 1.5
      );
      if (blocked) continue;
      const px = toX(bx);
      const py = toY(g.y);
      this.drawSoftGlow(ctx, px, py - 12, 18 + (bFrame === 1 ? 2 : 0), biome.torchMid, 0.20);
      ctx.drawImage(brazierSprite.right, px - brazierSprite.anchorX, py - brazierSprite.anchorY);
    }

    for (let i = 0; i < state.structures.length; i++) {
      const st = state.structures[i];
      if (st.shattered) continue;
      if (st.x + st.width < worldLeft - 4 || st.x > worldRight + 4) continue;
      this.drawSingleStructure(ctx, state, st, biome, state.time, toX, toY, ppm);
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
    state: RunState,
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
      const h = Math.max(9, Math.round(st.height * ppm));
      const crumbleShake = st.collapseTimer && st.collapseTimer > 0 ? Math.round(Math.sin(time * 48) * 1.5) : 0;
      const py = topY + crumbleShake;

      // Crisp dark outline + beveled top cap
      ctx.fillStyle = biome.outline;
      ctx.fillRect(x0 - 1, py - 1, w + 2, h + 2);
      ctx.fillStyle = biome.capLight;
      ctx.fillRect(x0, py, w, 2);
      ctx.fillStyle = biome.capMid;
      ctx.fillRect(x0, py + 2, w, 2);

      // Detailed pixel stone bricks across platform body
      ctx.fillStyle = biome.brickMid;
      ctx.fillRect(x0, py + 4, w, Math.max(2, h - 4));
      ctx.fillStyle = biome.brickDark;
      ctx.fillRect(x0, py + h - 2, w, 2);
      for (let bx = x0 + 6; bx < x0 + w - 4; bx += 10) {
        ctx.fillStyle = biome.mortar;
        ctx.fillRect(bx, py + 4, 1, h - 4);
        ctx.fillStyle = biome.brickLight;
        ctx.fillRect(bx + 1, py + 4, 4, 1);
        ctx.fillStyle = biome.trimAccent;
        ctx.fillRect(bx + 3, py + Math.min(h - 3, 6), 3, 1);
      }

      // Sculpted stone corbel brackets + hanging pixel vines under platform
      ctx.fillStyle = biome.outline;
      ctx.fillRect(x0 + 3, py + h + 1, 5, 4);
      ctx.fillRect(x0 + w - 8, py + h + 1, 5, 4);
      ctx.fillStyle = biome.brickDark;
      ctx.fillRect(x0 + 4, py + h + 1, 3, 3);
      ctx.fillRect(x0 + w - 7, py + h + 1, 3, 3);
      // Hanging moss / ivy strands
      ctx.fillStyle = biome.foliageDark;
      ctx.fillRect(x0 + 12, py + h + 1, 2, 5);
      ctx.fillRect(x0 + w - 16, py + h + 1, 2, 4);
      ctx.fillStyle = biome.foliageLight;
      ctx.fillRect(x0 + 12, py + h + 1, 1, 3);
    } else if (st.kind === 'arch') {
      // Independently sample left and right terrain elevations so pillars NEVER float on slopes!
      const leftGround = sampleTerrain(state.spans, st.x + 0.3);
      const rightGround = sampleTerrain(state.spans, st.x + st.width - 0.3);
      const leftBaseY = toY(leftGround.solid ? leftGround.y : st.y) + 4;
      const rightBaseY = toY(rightGround.solid ? rightGround.y : st.y) + 4;
      const midGroundY = toY(st.y);
      const clearH = Math.round((st.clearance ?? 1.2) * ppm);
      const roofH = Math.max(16, Math.round((st.height - (st.clearance ?? 1.2)) * ppm));
      const roofTop = midGroundY - clearH - roofH;
      const lintelBottom = roofTop + roofH;

      // Left & Right Fluted Carved Stone Columns (firmly rooted into sloped terrain!)
      const colW = 8;
      const leftColH = Math.max(10, leftBaseY - lintelBottom);
      const rightColH = Math.max(10, rightBaseY - lintelBottom);

      // Left column
      ctx.fillStyle = biome.outline;
      ctx.fillRect(x0 - 1, lintelBottom, colW + 2, leftColH);
      ctx.fillStyle = biome.brickMid;
      ctx.fillRect(x0, lintelBottom, colW, leftColH);
      ctx.fillStyle = biome.brickLight;
      ctx.fillRect(x0 + 1, lintelBottom, 2, leftColH);
      ctx.fillStyle = biome.brickDark;
      ctx.fillRect(x0 + colW - 2, lintelBottom, 2, leftColH);
      // Column capital & base stone
      ctx.fillStyle = biome.capMid;
      ctx.fillRect(x0 - 2, lintelBottom, colW + 4, 3);
      ctx.fillRect(x0 - 2, leftBaseY - 5, colW + 4, 3);

      // Right column
      const rx = x0 + w - colW;
      ctx.fillStyle = biome.outline;
      ctx.fillRect(rx - 1, lintelBottom, colW + 2, rightColH);
      ctx.fillStyle = biome.brickMid;
      ctx.fillRect(rx, lintelBottom, colW, rightColH);
      ctx.fillStyle = biome.brickLight;
      ctx.fillRect(rx + 1, lintelBottom, 2, rightColH);
      ctx.fillStyle = biome.brickDark;
      ctx.fillRect(rx + colW - 2, lintelBottom, 2, rightColH);
      ctx.fillStyle = biome.capMid;
      ctx.fillRect(rx - 2, lintelBottom, colW + 4, 3);
      ctx.fillRect(rx - 2, rightBaseY - 5, colW + 4, 3);

      // Detailed Brick-Textured Temple Portico Lintel (ZERO flat brown boxes!)
      const lx = x0 - 3;
      const lw = w + 6;
      ctx.fillStyle = biome.outline;
      ctx.fillRect(lx - 1, roofTop - 1, lw + 2, roofH + 2);
      // Base masonry fill
      ctx.fillStyle = biome.brickMid;
      ctx.fillRect(lx, roofTop + 3, lw, roofH - 5);

      // Staggered stone brick courses across the entire lintel face!
      for (let row = 0; row * 5 < roofH - 6; row++) {
        const by = roofTop + 4 + row * 5;
        const bh = Math.min(4, roofTop + roofH - 3 - by);
        if (bh <= 0) break;
        const offset = (row % 2) * 6;
        for (let bx = lx + offset; bx < lx + lw; bx += 12) {
          const bw = Math.min(11, lx + lw - bx);
          const r = hash2(bx + st.id, row + 3);
          ctx.fillStyle = r > 0.65 ? biome.brickLight : r < 0.25 ? biome.brickDark : biome.brickMid;
          ctx.fillRect(bx, by, bw, bh);
          ctx.fillStyle = biome.mortar;
          ctx.fillRect(bx + bw, by, 1, bh);
        }
        ctx.fillStyle = biome.mortar;
        ctx.fillRect(lx, by + bh, lw, 1);
      }

      // Stepped cornice cap & battlements along top of temple portico
      ctx.fillStyle = biome.capLight;
      ctx.fillRect(lx, roofTop, lw, 2);
      ctx.fillStyle = biome.capMid;
      ctx.fillRect(lx, roofTop + 2, lw, 2);
      for (let mx = lx + 2; mx < lx + lw - 6; mx += 14) {
        ctx.fillStyle = biome.outline;
        ctx.fillRect(mx - 1, roofTop - 4, 8, 4);
        ctx.fillStyle = biome.capMid;
        ctx.fillRect(mx, roofTop - 3, 6, 3);
        ctx.fillStyle = biome.capLight;
        ctx.fillRect(mx, roofTop - 3, 6, 1);
      }

      // Underside cornice shadow + glowing carved runic keystone in center
      ctx.fillStyle = biome.brickDark;
      ctx.fillRect(lx, lintelBottom - 3, lw, 3);
      const midX = x0 + Math.floor(w * 0.5);
      ctx.fillStyle = biome.outline;
      ctx.fillRect(midX - 5, lintelBottom - 6, 10, 8);
      ctx.fillStyle = biome.capMid;
      ctx.fillRect(midX - 4, lintelBottom - 5, 8, 6);
      ctx.fillStyle = biome.trimAccent;
      ctx.fillRect(midX - 2, lintelBottom - 3, 4, 2);
    } else if (st.kind === 'barrier') {
      const baseY = toY(st.y);
      const h = Math.max(22, Math.round(st.height * ppm));
      const cx = x0 + Math.round(w * 0.5);
      this.drawSoftGlow(ctx, cx, baseY - Math.round(h * 0.5), 14, biome.crystalMid, 0.22);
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
      const h = Math.max(42, Math.round(st.height * ppm));
      ctx.fillStyle = biome.outline;
      ctx.fillRect(x0 - 1, baseY - h - 1, w + 2, h + 2);
      ctx.fillStyle = biome.brickDark;
      ctx.fillRect(x0, baseY - h, w, h);
      ctx.fillStyle = biome.brickLight;
      ctx.fillRect(x0 + 1, baseY - h, 2, h);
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
      const rad = Math.max(9, Math.round(st.height * ppm * 0.42));
      this.drawSoftGlow(ctx, cx, cy, rad + 4, biome.portalRing, 0.18);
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
      const h = 30;
      const sway = Math.round(Math.sin(time * 4.5 + st.x) * 2 + (st.ripple ?? 0) * 3);
      ctx.fillStyle = biome.outline;
      ctx.fillRect(x0 - 1, baseY - h - 2, 3, h + 2);
      ctx.fillStyle = biome.capLight;
      ctx.fillRect(x0, baseY - h - 2, 1, h + 2);
      for (let by = 0; by < 16; by++) {
        const bw = by > 11 ? 16 - by : 6;
        const ox = Math.round((by / 16) * sway);
        ctx.fillStyle = '#120917';
        ctx.fillRect(x0 + 1 + ox, baseY - h + 2 + by, bw + 2, 1);
        ctx.fillStyle = by % 5 === 0 ? '#ffe08a' : '#d62849';
        ctx.fillRect(x0 + 2 + ox, baseY - h + 2 + by, bw, 1);
      }
    } else if (st.kind === 'boulder') {
      const cx = toX(st.x + st.width * 0.5);
      const cy = toY(st.y + st.height * 0.5);
      const r = Math.max(7, Math.round(st.width * ppm * 0.45));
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
    this.drawSoftGlow(ctx, px, py - 24, 30, biome.portalRing, 0.24);
    ctx.fillStyle = biome.outline;
    ctx.fillRect(px - 20, py - 50, 8, 50);
    ctx.fillRect(px + 12, py - 50, 8, 50);
    ctx.fillRect(px - 24, py - 58, 48, 10);
    ctx.fillStyle = biome.brickMid;
    ctx.fillRect(px - 19, py - 49, 6, 49);
    ctx.fillRect(px + 13, py - 49, 6, 49);
    ctx.fillRect(px - 23, py - 57, 46, 8);
    ctx.fillStyle = biome.capLight;
    ctx.fillRect(px - 23, py - 57, 46, 2);

    const pulse = Math.round(Math.sin(time * 5) * 2);
    this.fillPixelCircle(ctx, px, py - 24, 12 + pulse, biome.portalRing);
    this.fillPixelCircle(ctx, px, py - 24, 8, biome.portalCore);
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
      const py = toY(sh.y) + Math.round(Math.sin(state.time * 4.2 + sh.phase) * 2);
      this.drawSoftGlow(ctx, px, py, 7, biome.torchMid, 0.16);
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

      if (e.kind === 'scarab' && !isDying) {
        ctx.fillStyle = 'rgba(8, 5, 16, 0.55)';
        ctx.fillRect(px - 8, py - 1, 16, 2);
      }

      if (isBoss && !isDying) {
        this.drawSoftGlow(
          ctx,
          px,
          py - 18 * scale + yHover,
          26 + Math.round(Math.sin(state.time * 8) * 3),
          enraged ? '#ff3b5c' : biome.torchMid,
          0.26
        );
      } else if (tele > 0.35 && !isDying) {
        this.drawSoftGlow(ctx, px, py - 8 + yHover, 12, '#ff8c42', 0.24);
      }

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

      if (!isDying && !isBoss && maxHp > 25 && (hp < maxHp || tele > 0.3)) {
        const bw = 20;
        const bx = px - Math.floor(bw * 0.5);
        const by = py - sprite.h * scale - 5 + yHover;
        const fillW = Math.max(1, Math.round((hp / maxHp) * bw));
        ctx.fillStyle = '#0a0712';
        ctx.fillRect(bx - 1, by - 1, bw + 2, 4);
        ctx.fillStyle = hitFlash ? '#fff4c2' : '#ff3b5c';
        ctx.fillRect(bx, by, fillW, 2);
      }
    }

    for (let i = 0; i < state.orbs.length; i++) {
      const o = state.orbs[i];
      if (!o.active) continue;
      const ox = toX(o.x);
      const oy = toY(o.y);
      const col = o.parried ? '#6ef3ff' : '#ff4268';
      this.drawSoftGlow(ctx, ox, oy, 9, col, 0.25);
      this.fillPixelCircle(ctx, ox, oy, 4, col);
      this.fillPixelCircle(ctx, ox, oy, 2, '#ffffff');
    }
  }

  // ==========================================================================
  // 7. HERO RONIN, NECK-ANCHORED CRIMSON SCARF & SHADOW DASH AFTERIMAGES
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
    const hx = toX(r.x);
    const hy = toY(r.y);

    // 1. Shadow Dash pixel silhouette afterimages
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

    // 2. Neck-Anchored Flowing Crimson Pixel Scarf (shifted to lock directly onto hero collar!)
    if (state.scarf.length > 1) {
      const neckTargetX = hx + (facingRight ? -2 : 2);
      const neckTargetY = hy - (r.sliding ? 8 : 15);
      const rawX0 = toX(state.scarf[0].x);
      const rawY0 = toY(state.scarf[0].y);
      const shiftX = neckTargetX - rawX0;
      const shiftY = neckTargetY - rawY0;

      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < state.scarf.length - 1; i++) {
          const n0 = state.scarf[i];
          const n1 = state.scarf[i + 1];
          const x0 = toX(n0.x) + shiftX;
          const y0 = toY(n0.y) + shiftY;
          const x1 = toX(n1.x) + shiftX;
          const y1 = toY(n1.y) + shiftY;
          const steps = Math.max(1, Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)));
          const thick = i < 4 ? 2 : 1;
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

    if (r.grounded) {
      ctx.fillStyle = 'rgba(8, 5, 16, 0.55)';
      ctx.fillRect(hx - 6, hy - 1, 12, 2);
    }

    this.drawSoftGlow(
      ctx,
      hx + (facingRight ? 4 : -4),
      hy - 12,
      r.dashing ? 16 : 12,
      r.dashing ? '#6ef3ff' : biome.torchMid,
      r.dashing ? 0.24 : 0.12
    );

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
      const rad = Math.max(9, Math.round(s.radius * ppm * 0.55));

      ctx.save();
      ctx.globalAlpha = Math.min(1, k * 1.4);
      if (s.kind === 'slash') {
        const dir = Math.cos(s.angle) >= 0 ? 1 : -1;
        const startA = dir > 0 ? -1.15 : Math.PI - 1.15;
        const endA = dir > 0 ? 1.05 : Math.PI + 1.05;
        for (let step = 0; step <= 18; step++) {
          const t = step / 18;
          const a = startA + (endA - startA) * t;
          const thickness = Math.round(Math.sin(t * Math.PI) * 4 * k + 1);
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
  // 9. CRISP 1-3PX PIXEL PARTICLES & DRIFTING ATMOSPHERIC EMBERS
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
        const ringR = Math.max(3, Math.round(p.size * 12 * (1 - k * 0.65)));
        for (let a = 0; a < 16; a++) {
          const ang = (a / 16) * Math.PI * 2;
          ctx.fillRect(px + Math.round(Math.cos(ang) * ringR), py + Math.round(Math.sin(ang) * ringR), 1, 1);
        }
      } else {
        const sz = Math.max(1, Math.min(3, Math.round(p.size * 5 * k)));
        ctx.fillRect(px, py, sz, sz);
      }
      ctx.restore();
    }

    for (let e = 0; e < 20; e++) {
      const speed = 9 + (e % 5) * 5;
      const ex = (((Math.floor(hash2(e, 7) * W - state.time * speed - state.camera.x * 14)) % W) + W) % W;
      const ey =
        (((Math.floor(hash2(e, 19) * H - state.time * (3 + (e % 3) * 2) + Math.sin(state.time * 2 + e) * 5)) % H) +
          H) %
        H;
      ctx.fillStyle = e % 3 === 0 ? '#ffffff' : biome.emberColor;
      ctx.fillRect(ex, ey, 1, 1);
    }
  }

  private drawAtmospherePass(
    ctx: CanvasRenderingContext2D,
    state: RunState,
    biome: PixelBiomePalette,
    W: number,
    H: number
  ): void {
    if (state.lightPulse > 0.05) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.20, state.lightPulse * 0.22);
      ctx.fillStyle = biome.sunCore;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    ctx.fillStyle = 'rgba(6, 4, 14, 0.20)';
    ctx.fillRect(0, 0, W, 10);
    ctx.fillRect(0, H - 12, W, 12);
  }

  dispose(): void {
    // Pure 2D canvas
  }
}
