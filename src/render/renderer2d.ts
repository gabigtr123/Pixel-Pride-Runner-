import type { RunState, WorldEnemy, WorldStructure } from '../core/types.ts';
import { sampleGhostAt } from '../core/physics.ts';
import {
  sampleEndlessPalette,
  WORLD_PALETTES,
  type WorldPalette,
} from '../world/palettes.ts';
import { sampleRibbonY, sampleSpan } from '../world/terrain.ts';
import {
  getViewportMetrics,
  worldToScreenX,
  worldToScreenY,
  type ViewportMetrics,
} from './camera.ts';
import { getArtAssets, isImageReady, type EnemySpriteKey, type HeroPoseKey } from './artAssets.ts';

const VIADUCT_WALL_H = 6.8;
const VIADUCT_TILE_W = VIADUCT_WALL_H * 2.0;

function getActivePalette(state: RunState): WorldPalette {
  if (state.mode === 'endless' && !state.isTitleDemo) {
    return sampleEndlessPalette(state.skyCycle);
  }
  return WORLD_PALETTES[state.worldId];
}

/**
 * Illustrated 2D Art Renderer (Ori / Rayman Legends flat illustrated style):
 * Renders the exact same 19 hand-painted studio assets as the 2.5D WebGL engine:
 * - Full-bleed painted world panoramas (`bg_*.webp`) with smooth parallax pan
 * - Curved carved stone viaducts (`stone_*.png`) with true see-through semicircular arches
 * - Hand-painted hooded warrior animation poses (`hero_*.png`) + silky quadratic twin scarf
 * - Hand-painted enemies (`enemy_*.png`), glowing coral-gold grind rails, crescent slash VFX
 */
export class Minimalist2DRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private readonly art = getArtAssets();
  private cssW = 0;
  private cssH = 0;
  private dpr = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not acquire 2D canvas context');
    this.ctx = ctx;
    this.resize(canvas.clientWidth || 1280, canvas.clientHeight || 720);
  }

  resize(width: number, height: number): void {
    const safeW = Math.max(1, Math.floor(width));
    const safeH = Math.max(1, Math.floor(height));
    const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
    if (this.cssW === safeW && this.cssH === safeH && this.dpr === dpr) return;
    this.cssW = safeW;
    this.cssH = safeH;
    this.dpr = dpr;
    this.canvas.width = Math.floor(safeW * dpr);
    this.canvas.height = Math.floor(safeH * dpr);
  }

  render(state: RunState): void {
    const ctx = this.ctx;
    const w = this.cssW;
    const h = this.cssH;
    const p = getActivePalette(state);
    const cam = state.camera;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    const shakeX = cam.shake > 0 ? Math.sin(state.time * 58) * cam.shake * 7 : 0;
    const shakeY = cam.shake > 0 ? Math.cos(state.time * 67) * cam.shake * 5 : 0;
    ctx.translate(w * 0.5 + shakeX, h * 0.5 + shakeY);
    if (Math.abs(cam.roll) > 0.0004) ctx.rotate(cam.roll);
    ctx.translate(-w * 0.5, -h * 0.5);

    const m = getViewportMetrics(cam, w, h);

    // 1. Hand-Painted World Panorama with Smooth Parallax Overscan
    this.drawPaintedPanorama(ctx, w, h, state, p);
    this.drawBirds(ctx, state, p, m);

    // 2. Back Structures & Sanctum Finish Gate
    if (state.mode === 'stage' && state.stageLength > 0) {
      this.drawSanctumGate(ctx, state, p, m);
    }
    for (let i = 0; i < state.structures.length; i++) {
      const s = state.structures[i];
      if (s.shattered || s.x + s.width < m.worldLeft - 6 || s.x > m.worldRight + 6) continue;
      if (
        s.kind === 'platform' ||
        s.kind === 'arch' ||
        s.kind === 'monolith' ||
        s.kind === 'ribbon' ||
        s.kind === 'updraft' ||
        s.kind === 'bridge' ||
        s.kind === 'banner'
      ) {
        this.drawStructure(ctx, s, state, p, m);
      }
    }

    // 3. Curved Carved Arched Stone Viaduct Terrain (see-through arches over painted vista!)
    this.drawTerrain(ctx, state, p, m);

    // 4. Interactive Foreground Structures
    for (let i = 0; i < state.structures.length; i++) {
      const s = state.structures[i];
      if (s.shattered || s.x + s.width < m.worldLeft - 4 || s.x > m.worldRight + 4) continue;
      if (
        s.kind === 'gate' ||
        s.kind === 'barrier' ||
        s.kind === 'hazard' ||
        s.kind === 'bounce' ||
        s.kind === 'ring' ||
        s.kind === 'boulder'
      ) {
        this.drawStructure(ctx, s, state, p, m);
      }
    }

    // 5. Shards, Painted Enemies & Energy Orbs
    this.drawShards(ctx, state, p, m);
    this.drawEnemies(ctx, state, p, m);
    this.drawOrbs(ctx, state, p, m);

    // 6. Ghost Companion, Afterimages, Silky Quadratic Ribbon Scarf & Painted Hooded Warrior
    this.drawGhostCompanion(ctx, state, p, m);
    this.drawAfterimages(ctx, state, p, m);
    this.drawScarf(ctx, state, p, m);
    this.drawHero(ctx, state, p, m);

    // 7. Crescent Slash / Parry / Slam VFX & Glowing Particles
    this.drawSlashes(ctx, state, m);
    this.drawParticles(ctx, state, m);

    // 8. Soft Cinematic Vignette & Luminous Pulse
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, h * 0.36, w * 0.5, h * 0.5, w * 0.74);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(5,6,14,0.30)');
    ctx.fillStyle = vig;
    ctx.fillRect(-32, -32, w + 64, h + 64);

    if (state.lightPulse > 0.01) {
      ctx.fillStyle = p.accentGlow;
      ctx.globalAlpha = state.lightPulse * 0.14;
      ctx.fillRect(-32, -32, w + 64, h + 64);
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  private drawPaintedPanorama(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    state: RunState,
    p: WorldPalette
  ): void {
    const img = this.art.bgImg[state.worldId];
    if (isImageReady(img)) {
      const zoom = 1.15;
      const imgAspect = img.naturalWidth / img.naturalHeight;
      let drawW = w * zoom;
      let drawH = drawW / imgAspect;
      if (drawH < h * zoom) {
        drawH = h * zoom;
        drawW = drawH * imgAspect;
      }
      const maxPanX = Math.max(4, (drawW - w) * 0.42);
      const panX = -Math.sin(state.camera.x * 0.0042) * maxPanX;
      const maxPanY = Math.max(4, (drawH - h) * 0.34);
      const panY = Math.max(-maxPanY, Math.min(maxPanY, state.camera.y * 5.2));
      const dx = (w - drawW) * 0.5 + panX;
      const dy = (h - drawH) * 0.5 + panY;
      ctx.drawImage(img, dx, dy, drawW, drawH);
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, p.skyTop);
      g.addColorStop(0.55, p.skyMid);
      g.addColorStop(1, p.skyHorizon);
      ctx.fillStyle = g;
      ctx.fillRect(-32, -32, w + 64, h + 64);
    }
  }

  private drawBirds(ctx: CanvasRenderingContext2D, state: RunState, p: WorldPalette, m: ViewportMetrics): void {
    ctx.save();
    ctx.strokeStyle = p.heroBody;
    ctx.globalAlpha = 0.54;
    ctx.lineCap = 'round';
    for (let i = 0; i < state.birds.length; i++) {
      const b = state.birds[i];
      if (!b.active) continue;
      const sx = worldToScreenX(b.x, state.camera, m);
      const sy = worldToScreenY(b.y, state.camera, m);
      if (sx < -40 || sx > m.width + 40) continue;
      const span = b.scale * m.ppm * 1.05;
      const flap = Math.sin(b.wingPhase) * span * 0.42;
      ctx.lineWidth = Math.max(1.3, span * 0.13);
      ctx.beginPath();
      ctx.moveTo(sx - span, sy - flap);
      ctx.quadraticCurveTo(sx - span * 0.42, sy - span * 0.26, sx, sy);
      ctx.quadraticCurveTo(sx + span * 0.42, sy - span * 0.26, sx + span, sy - flap);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Tiles the transparent carved arched viaduct stone strip seamlessly along curved terrain spans
   * so the painted sunset, waterfalls, and aurora mirror sea shine cleanly through every arch!
   */
  private drawTerrain(ctx: CanvasRenderingContext2D, state: RunState, p: WorldPalette, m: ViewportMetrics): void {
    const stoneImg = this.art.stoneImg[state.worldId];
    const stoneReady = isImageReady(stoneImg);
    const drawH = VIADUCT_WALL_H * m.ppm;

    for (let i = 0; i < state.spans.length; i++) {
      const span = state.spans[i];
      if (span.endX < m.worldLeft - 2 || span.startX > m.worldRight + 2) continue;
      const x0 = Math.max(span.startX, m.worldLeft - 1.5);
      const x1 = Math.min(span.endX, m.worldRight + 1.5);

      if (stoneReady) {
        const imgW = stoneImg.naturalWidth;
        const imgH = stoneImg.naturalHeight;
        const sliceW = 0.22; // ~12px vertical strips smoothly hugging hills & slopes

        for (let wx = x0; wx < x1; wx += sliceW) {
          const wxNext = Math.min(x1, wx + sliceW);
          const wSeg = wxNext - wx;
          if (wSeg <= 0.001) continue;

          const sx = worldToScreenX(wx, state.camera, m);
          const sxNext = worldToScreenX(wxNext, state.camera, m);
          const sy = worldToScreenY(sampleSpan(span, (wx + wxNext) * 0.5).y, state.camera, m);
          const dstW = Math.max(1, sxNext - sx + 0.75);

          const u0 = (((wx / VIADUCT_TILE_W) % 1) + 1) % 1;
          const uSpan = wSeg / VIADUCT_TILE_W;
          if (u0 + uSpan <= 1) {
            ctx.drawImage(
              stoneImg,
              u0 * imgW,
              0,
              Math.max(1, uSpan * imgW),
              imgH,
              sx,
              sy - 1,
              dstW,
              drawH
            );
          } else {
            const firstFrac = (1 - u0) / uSpan;
            const splitW = dstW * firstFrac;
            ctx.drawImage(
              stoneImg,
              u0 * imgW,
              0,
              Math.max(1, (1 - u0) * imgW),
              imgH,
              sx,
              sy - 1,
              splitW + 0.6,
              drawH
            );
            ctx.drawImage(
              stoneImg,
              0,
              0,
              Math.max(1, (u0 + uSpan - 1) * imgW),
              imgH,
              sx + splitW,
              sy - 1,
              dstW - splitW + 0.6,
              drawH
            );
          }
        }
      } else {
        // Fallback while image streams in
        ctx.save();
        ctx.fillStyle = p.terrainMain;
        ctx.beginPath();
        const s0 = worldToScreenX(x0, state.camera, m);
        const s1 = worldToScreenX(x1, state.camera, m);
        ctx.moveTo(s0, m.height + 24);
        for (let wx = x0; wx <= x1; wx += 0.6) {
          ctx.lineTo(worldToScreenX(wx, state.camera, m), worldToScreenY(sampleSpan(span, wx).y, state.camera, m));
        }
        ctx.lineTo(s1, m.height + 24);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Crisp sunlit flagstone crest highlight along road edge
      ctx.save();
      ctx.beginPath();
      const crestStep = 0.5;
      let first = true;
      for (let wx = x0; wx <= x1; wx += crestStep) {
        const sx = worldToScreenX(wx, state.camera, m);
        const sy = worldToScreenY(sampleSpan(span, wx).y, state.camera, m);
        if (first) {
          ctx.moveTo(sx, sy);
          first = false;
        } else {
          ctx.lineTo(sx, sy);
        }
      }
      ctx.lineTo(worldToScreenX(x1, state.camera, m), worldToScreenY(sampleSpan(span, x1).y, state.camera, m));
      ctx.strokeStyle = p.terrainCrest;
      ctx.lineWidth = Math.max(3, m.ppm * 0.11);
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.85;
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawStructure(
    ctx: CanvasRenderingContext2D,
    s: WorldStructure,
    state: RunState,
    p: WorldPalette,
    m: ViewportMetrics
  ): void {
    const x0 = worldToScreenX(s.x, state.camera, m);
    const x1 = worldToScreenX(s.x + s.width, state.camera, m);
    const sw = x1 - x0;
    const baseY = worldToScreenY(s.y, state.camera, m);
    const topY = worldToScreenY(s.y + s.height, state.camera, m);
    const sh = baseY - topY;

    if (s.kind === 'platform') {
      const stoneImg = this.art.stoneImg[state.worldId];
      const drawH = VIADUCT_WALL_H * m.ppm;
      if (isImageReady(stoneImg)) {
        const imgW = stoneImg.naturalWidth;
        const imgH = stoneImg.naturalHeight;
        let wx = s.x;
        const endX = s.x + s.width;
        while (wx < endX - 0.01) {
          const u0 = (((wx / VIADUCT_TILE_W) % 1) + 1) % 1;
          const remTileWorld = (1 - u0) * VIADUCT_TILE_W;
          const chunkW = Math.min(endX - wx, remTileWorld);
          const sx = worldToScreenX(wx, state.camera, m);
          const sxNext = worldToScreenX(wx + chunkW, state.camera, m);
          ctx.drawImage(
            stoneImg,
            u0 * imgW,
            0,
            Math.max(1, (chunkW / VIADUCT_TILE_W) * imgW),
            imgH,
            sx,
            topY,
            Math.max(1, sxNext - sx + 0.8),
            drawH
          );
          wx += chunkW;
        }
      } else {
        ctx.fillStyle = p.archFace;
        ctx.fillRect(x0, topY, sw, sh);
      }
      ctx.fillStyle = p.terrainCrest;
      ctx.fillRect(x0 - 2, topY - 1, sw + 4, Math.max(3, m.ppm * 0.11));
      return;
    }

    if (s.kind === 'arch') {
      const clearance = s.clearance ?? 1.25;
      const lintelBotY = worldToScreenY(s.y + clearance, state.camera, m);
      ctx.save();
      ctx.fillStyle = p.archShade;
      ctx.fillRect(x0, lintelBotY, m.ppm * 0.42, baseY - lintelBotY + 8);
      ctx.fillRect(x1 - m.ppm * 0.42, lintelBotY, m.ppm * 0.42, baseY - lintelBotY + 8);
      const ag = ctx.createLinearGradient(0, topY, 0, lintelBotY);
      ag.addColorStop(0, p.archFace);
      ag.addColorStop(1, p.archShade);
      ctx.fillStyle = ag;
      ctx.fillRect(x0, topY, sw, lintelBotY - topY);
      ctx.fillStyle = p.archTop;
      ctx.fillRect(x0 - 3, topY - 2, sw + 6, Math.max(4, (lintelBotY - topY) * 0.22));
      ctx.restore();
      return;
    }

    if (s.kind === 'ribbon') {
      const endY = s.endY ?? s.y;
      const traceCurve = (): void => {
        ctx.beginPath();
        for (let k = 0; k <= 24; k++) {
          const wx = s.x + (s.width * k) / 24;
          const px = worldToScreenX(wx, state.camera, m);
          const py = worldToScreenY(sampleRibbonY(s.x, s.y, s.width, endY, wx).y, state.camera, m);
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
      };
      ctx.save();
      ctx.fillStyle = p.archShade;
      const postW = Math.max(5, m.ppm * 0.30);
      ctx.fillRect(x0 - postW * 0.5, baseY, postW, m.height - baseY + 24);
      const endSy = worldToScreenY(endY, state.camera, m);
      ctx.fillRect(x1 - postW * 0.5, endSy, postW, m.height - endSy + 24);

      ctx.lineCap = 'round';
      ctx.strokeStyle = p.scarfBase;
      ctx.globalAlpha = 0.32;
      ctx.lineWidth = Math.max(16, m.ppm * 0.70);
      traceCurve();
      ctx.stroke();

      ctx.strokeStyle = p.accent;
      ctx.globalAlpha = 0.94;
      ctx.lineWidth = Math.max(6, m.ppm * 0.24);
      traceCurve();
      ctx.stroke();

      ctx.strokeStyle = '#FFFCE6';
      ctx.globalAlpha = 1;
      ctx.lineWidth = Math.max(2.2, m.ppm * 0.08);
      traceCurve();
      ctx.stroke();

      ctx.strokeStyle = p.accentGlow;
      ctx.lineWidth = 1.6;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      for (let sp = 0; sp < 5; sp++) {
        const u = (state.time * 0.65 + sp * 0.2) % 1;
        const wx = s.x + s.width * u;
        const px = worldToScreenX(wx, state.camera, m);
        const py = worldToScreenY(sampleRibbonY(s.x, s.y, s.width, endY, wx).y, state.camera, m);
        const j = Math.sin(state.time * 24 + sp * 5) * 6;
        ctx.moveTo(px - 10, py + j * 0.5);
        ctx.lineTo(px, py - j);
        ctx.lineTo(px + 10, py + j * 0.3);
      }
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (s.kind === 'monolith') {
      ctx.save();
      ctx.fillStyle = p.archShade;
      ctx.fillRect(x0 - 4, baseY - 2, sw + 8, m.ppm * 2.5);
      ctx.fillStyle = p.terrainMain;
      ctx.fillRect(x0, topY, sw, sh + 4);
      ctx.strokeStyle = p.archTop;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x0, topY, sw, sh + 4);
      ctx.fillStyle = p.accentGlow;
      for (let k = 0; k < 4; k++) {
        const cy = topY + sh * (0.2 + k * 0.19);
        const cx = (x0 + x1) * 0.5;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 6);
        ctx.lineTo(cx + 6, cy);
        ctx.lineTo(cx, cy + 6);
        ctx.lineTo(cx - 6, cy);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      return;
    }

    if (s.kind === 'boulder') {
      const cx = (x0 + x1) * 0.5;
      const rad = Math.max(10, sw * 0.52);
      ctx.save();
      ctx.translate(cx, baseY - rad * 0.94);
      ctx.rotate(s.rot ?? 0);
      const verts: Array<[number, number]> = [];
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2;
        const rr = rad * (k % 2 === 0 ? 1.02 : 0.86);
        verts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
      }
      ctx.beginPath();
      verts.forEach(([vx, vy], idx) => (idx === 0 ? ctx.moveTo(vx, vy) : ctx.lineTo(vx, vy)));
      ctx.closePath();
      const rg = ctx.createRadialGradient(-rad * 0.28, -rad * 0.3, rad * 0.1, 0, 0, rad);
      rg.addColorStop(0, p.archFace);
      rg.addColorStop(0.55, p.terrainMain);
      rg.addColorStop(1, p.terrainDeep);
      ctx.fillStyle = rg;
      ctx.fill();
      ctx.strokeStyle = p.hazardGlow;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(-rad * 0.45, -rad * 0.15);
      ctx.lineTo(-rad * 0.05, rad * 0.08);
      ctx.lineTo(rad * 0.38, -rad * 0.28);
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (s.kind === 'banner') {
      const wave = Math.sin(state.time * 7 + s.id) * m.ppm * 0.18;
      ctx.save();
      ctx.strokeStyle = p.archShade;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x0, baseY + 4);
      ctx.lineTo(x0, topY);
      ctx.stroke();
      ctx.fillStyle = s.triggered ? p.accentGlow : p.scarfBase;
      ctx.beginPath();
      ctx.moveTo(x0, topY + 2);
      ctx.quadraticCurveTo(x0 - m.ppm * 0.85, topY + wave, x0 - m.ppm * 1.7, topY + m.ppm * 0.18 - wave);
      ctx.lineTo(x0 - m.ppm * 1.35, topY + m.ppm * 0.30 - wave * 0.5);
      ctx.lineTo(x0 - m.ppm * 1.68, topY + m.ppm * 0.46 - wave);
      ctx.lineTo(x0, topY + m.ppm * 0.56);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      return;
    }

    if (s.kind === 'bounce') {
      const cx = (x0 + x1) * 0.5;
      ctx.save();
      ctx.fillStyle = p.archFace;
      ctx.fillRect(x0, baseY - m.ppm * 0.34, sw, m.ppm * 0.34);
      ctx.fillStyle = p.accentGlow;
      ctx.fillRect(cx - sw * 0.4, baseY - m.ppm * 0.48, sw * 0.8, m.ppm * 0.16);
      ctx.restore();
      return;
    }

    if (s.kind === 'ring' || s.kind === 'gate') {
      const cx = (x0 + x1) * 0.5;
      const cy = (baseY + topY) * 0.5;
      ctx.save();
      ctx.strokeStyle = s.triggered ? p.accentGlow : p.accent;
      ctx.lineWidth = Math.max(3, m.ppm * 0.13);
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.max(8, sw * 0.45), sh * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (s.kind === 'barrier') {
      ctx.save();
      ctx.fillStyle = p.accent;
      ctx.beginPath();
      ctx.moveTo(x0, baseY);
      ctx.lineTo((x0 + x1) * 0.5, topY);
      ctx.lineTo(x1, baseY);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = p.accentGlow;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (s.kind === 'bridge') {
      const fallPx = (s.fallOffset ?? 0) * m.ppm;
      const slabW = (sw - 6) / 3;
      ctx.fillStyle = p.archFace;
      for (let k = 0; k < 3; k++) {
        ctx.fillRect(x0 + k * (slabW + 3), topY + fallPx * (1 + k * 0.2), slabW, sh);
      }
      return;
    }

    if (s.kind === 'hazard') {
      ctx.save();
      ctx.fillStyle = p.hazard;
      ctx.strokeStyle = p.hazardGlow;
      ctx.lineWidth = 2;
      for (const ox of [0.22, 0.5, 0.78]) {
        const px = x0 + sw * ox;
        ctx.beginPath();
        ctx.moveTo(px - sw * 0.22, baseY + 2);
        ctx.lineTo(px, baseY - sh * (ox === 0.5 ? 1 : 0.72));
        ctx.lineTo(px + sw * 0.22, baseY + 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawEnemies(ctx: CanvasRenderingContext2D, state: RunState, p: WorldPalette, m: ViewportMetrics): void {
    const u = m.ppm;
    for (let i = 0; i < state.enemies.length; i++) {
      const e: WorldEnemy = state.enemies[i];
      if (!e.alive || e.x < m.worldLeft - 4 || e.x > m.worldRight + 6) continue;
      const sx = worldToScreenX(e.x, state.camera, m);
      const sy = worldToScreenY(e.y, state.camera, m);

      const spriteKey: EnemySpriteKey =
        e.kind === 'drone'
          ? 'drone'
          : e.kind === 'scarab'
            ? 'scarab'
            : state.worldId === 'sanctum'
              ? 'golemWinged'
              : 'golemAstral';
      const img = this.art.enemyImg[spriteKey];
      const tele = Math.min(1, e.telegraphTimer);

      ctx.save();
      ctx.translate(sx, sy);

      // Subtle glowing telegraph halo behind painted enemy
      const haloR = (e.kind === 'golem' ? 1.85 : 1.15) * u * (1 + tele * 0.35);
      const haloCy = e.kind === 'golem' ? -1.72 * u : e.kind === 'scarab' ? -0.78 * u : -0.25 * u;
      const halo = ctx.createRadialGradient(0, haloCy, 2, 0, haloCy, haloR);
      halo.addColorStop(0, tele > 0.25 ? 'rgba(255,235,180,0.65)' : `${p.hazardGlow}66`);
      halo.addColorStop(1, `${p.hazardGlow}00`);
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, haloCy, haloR, 0, Math.PI * 2);
      ctx.fill();

      if (isImageReady(img)) {
        if (e.kind === 'drone') {
          const hover = Math.sin(state.time * 3.8 + e.phase) * 0.16 * u;
          const size = 2.35 * u * (1 + tele * 0.10);
          ctx.translate(0, -0.25 * u - hover);
          ctx.rotate(Math.sin(state.time * 2.4 + e.phase) * 0.08);
          ctx.drawImage(img, -size * 0.5, -size * 0.5, size, size);
        } else if (e.kind === 'scarab') {
          // Contact shadow under armored legs
          ctx.fillStyle = 'rgba(7,6,12,0.42)';
          ctx.beginPath();
          ctx.ellipse(0, 2, u * 0.92, u * 0.18, 0, 0, Math.PI * 2);
          ctx.fill();
          const size = 2.48 * u;
          const bounce = Math.abs(Math.sin(state.time * 16 + e.phase)) * 0.06 * u;
          ctx.rotate(Math.sin(state.time * 16 + e.phase) * 0.045);
          // Feet sit at 0.94 from top of sprite
          ctx.drawImage(img, -size * 0.5, -size * 0.94 - bounce, size, size);
        } else {
          const hover = Math.sin(state.time * 2.6 + e.phase) * 0.18 * u;
          const base = state.worldId === 'sanctum' ? 4.0 : 3.65;
          const size = base * u * (1 + tele * 0.07);
          ctx.translate(-tele * 0.25 * u, -1.78 * u - hover);
          ctx.rotate(Math.sin(state.time * 1.8 + e.phase) * 0.035);
          ctx.drawImage(img, -size * 0.5, -size * 0.5, size, size);
        }
      }
      ctx.restore();
    }
  }

  private drawOrbs(ctx: CanvasRenderingContext2D, state: RunState, p: WorldPalette, m: ViewportMetrics): void {
    const u = m.ppm;
    ctx.save();
    for (let i = 0; i < state.orbs.length; i++) {
      const o = state.orbs[i];
      if (!o.active) continue;
      const sx = worldToScreenX(o.x, state.camera, m);
      const sy = worldToScreenY(o.y, state.camera, m);
      const col = o.parried ? p.accentGlow : o.color;
      const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, u * 0.95);
      g.addColorStop(0, '#FFFFFF');
      g.addColorStop(0.35, col);
      g.addColorStop(1, `${col}00`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, u * 0.95, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawSlashes(ctx: CanvasRenderingContext2D, state: RunState, m: ViewportMetrics): void {
    const u = m.ppm;
    ctx.save();
    for (let i = 0; i < state.slashes.length; i++) {
      const s = state.slashes[i];
      if (!s.active) continue;
      const k = s.life / s.maxLife;
      const sx = worldToScreenX(s.x, state.camera, m);
      const sy = worldToScreenY(s.y, state.camera, m);
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(s.angle);
      ctx.strokeStyle = s.color;
      if (s.kind === 'slash') {
        ctx.globalAlpha = Math.sin(k * Math.PI);
        ctx.lineWidth = Math.max(6, u * 0.28 * k);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, s.radius * u * 0.68, -Math.PI * 0.48, Math.PI * 0.48);
        ctx.stroke();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = Math.max(2, u * 0.09 * k);
        ctx.stroke();
      } else {
        ctx.globalAlpha = k * 0.92;
        ctx.lineWidth = Math.max(3, u * 0.14 * k);
        ctx.beginPath();
        ctx.arc(0, 0, s.radius * u * (0.4 + (1 - k) * 0.9), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  private drawSanctumGate(ctx: CanvasRenderingContext2D, state: RunState, p: WorldPalette, m: ViewportMetrics): void {
    const gx = state.stageLength;
    if (gx < m.worldLeft - 10 || gx > m.worldRight + 10) return;
    const sx = worldToScreenX(gx, state.camera, m);
    const ground = state.spans.find((sp) => gx >= sp.startX && gx <= sp.endX);
    const baseY = worldToScreenY(ground ? sampleSpan(ground, gx).y : 0, state.camera, m);
    ctx.save();
    const beam = ctx.createLinearGradient(sx, baseY, sx, 0);
    beam.addColorStop(0, `${p.accentGlow}88`);
    beam.addColorStop(1, `${p.accentGlow}00`);
    ctx.fillStyle = beam;
    ctx.fillRect(sx - m.ppm * 1.1, 0, m.ppm * 2.2, baseY);
    ctx.fillStyle = p.archFace;
    ctx.fillRect(sx - m.ppm * 1.4, baseY - m.ppm * 7.2, m.ppm * 0.65, m.ppm * 7.5);
    ctx.fillRect(sx + m.ppm * 0.75, baseY - m.ppm * 7.2, m.ppm * 0.65, m.ppm * 7.5);
    ctx.fillStyle = p.archTop;
    ctx.fillRect(sx - m.ppm * 1.7, baseY - m.ppm * 7.8, m.ppm * 3.4, m.ppm * 0.65);
    ctx.restore();
  }

  private drawShards(ctx: CanvasRenderingContext2D, state: RunState, p: WorldPalette, m: ViewportMetrics): void {
    ctx.save();
    for (let i = 0; i < state.shards.length; i++) {
      const sh = state.shards[i];
      if ((sh.collected && sh.collectAnim >= 1) || sh.x < m.worldLeft - 2 || sh.x > m.worldRight + 2) continue;
      const sx = worldToScreenX(sh.x, state.camera, m);
      const sy = worldToScreenY(sh.y + Math.sin(state.time * 3.6 + sh.phase) * 0.14, state.camera, m);
      const r = m.ppm * 0.28 * (sh.collected ? 1 + sh.collectAnim * 0.7 : 1);
      ctx.globalAlpha = sh.collected ? 1 - sh.collectAnim : 1;
      ctx.fillStyle = p.accent;
      ctx.beginPath();
      ctx.moveTo(sx, sy - r * 1.35);
      ctx.lineTo(sx + r * 0.85, sy);
      ctx.lineTo(sx, sy + r * 1.35);
      ctx.lineTo(sx - r * 0.85, sy);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FFFCE8';
      ctx.beginPath();
      ctx.moveTo(sx, sy - r * 0.65);
      ctx.lineTo(sx + r * 0.35, sy);
      ctx.lineTo(sx, sy + r * 0.65);
      ctx.lineTo(sx - r * 0.35, sy);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private drawGhostCompanion(ctx: CanvasRenderingContext2D, state: RunState, p: WorldPalette, m: ViewportMetrics): void {
    const g = sampleGhostAt(state.ghostPlayback, state.time);
    if (!g) return;
    const sx = worldToScreenX(g.x, state.camera, m);
    const sy = worldToScreenY(g.y, state.camera, m);
    ctx.save();
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = p.accentGlow;
    ctx.fillRect(sx - m.ppm * 0.2, sy - m.ppm * 1.4, m.ppm * 0.4, m.ppm * 1.3);
    ctx.restore();
  }

  private drawAfterimages(ctx: CanvasRenderingContext2D, state: RunState, p: WorldPalette, m: ViewportMetrics): void {
    const u = m.ppm;
    ctx.save();
    for (const a of state.afterimages) {
      if (!a.active || a.life <= 0) continue;
      ctx.globalAlpha = (a.life / a.maxLife) * 0.28;
      ctx.fillStyle = p.accent;
      const sx = worldToScreenX(a.x, state.camera, m);
      const sy = worldToScreenY(a.y, state.camera, m);
      ctx.beginPath();
      ctx.ellipse(sx, sy - u * 0.9, u * 0.28, u * 0.72, -a.leanAngle, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawScarf(ctx: CanvasRenderingContext2D, state: RunState, _p: WorldPalette, m: ViewportMetrics): void {
    const scarf = state.scarf;
    if (scarf.length < 3) return;

    const drawRibbon = (color: string, widthScale: number, phase: number, alpha: number, yShift: number): void => {
      const n = scarf.length;
      const pts: Array<{ x: number; y: number }> = [];
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        const wOff = Math.sin(state.time * 9.5 - i * 0.58 + phase) * 0.14 * t;
        pts.push({
          x: worldToScreenX(scarf[i].x - 0.10, state.camera, m),
          y: worldToScreenY(scarf[i].y + yShift + wOff, state.camera, m),
        });
      }

      const upper: Array<{ x: number; y: number }> = [];
      const lower: Array<{ x: number; y: number }> = [];
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        const i0 = Math.max(0, i - 1);
        const i1 = Math.min(n - 1, i + 1);
        let dx = pts[i1].x - pts[i0].x;
        let dy = pts[i1].y - pts[i0].y;
        const len = Math.hypot(dx, dy) || 1;
        dx /= len;
        dy /= len;
        const nx = -dy;
        const ny = dx;
        const halfW = Math.max(1.2, m.ppm * 0.16 * widthScale * (1 - t * 0.85));
        upper.push({ x: pts[i].x + nx * halfW, y: pts[i].y + ny * halfW });
        lower.push({ x: pts[i].x - nx * halfW, y: pts[i].y - ny * halfW });
      }

      ctx.save();
      ctx.fillStyle = color;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.moveTo(upper[0].x, upper[0].y);
      for (let i = 1; i < n - 1; i++) {
        const mx = (upper[i].x + upper[i + 1].x) * 0.5;
        const my = (upper[i].y + upper[i + 1].y) * 0.5;
        ctx.quadraticCurveTo(upper[i].x, upper[i].y, mx, my);
      }
      ctx.lineTo(upper[n - 1].x, upper[n - 1].y);
      for (let i = n - 1; i > 1; i--) {
        const mx = (lower[i].x + lower[i - 1].x) * 0.5;
        const my = (lower[i].y + lower[i - 1].y) * 0.5;
        ctx.quadraticCurveTo(lower[i].x, lower[i].y, mx, my);
      }
      ctx.lineTo(lower[0].x, lower[0].y);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    drawRibbon(state.overdrive ? '#FFE699' : '#E8A535', 0.66, 1.45, 0.90, 0.04);
    drawRibbon('#C42334', 0.86, 0, 0.96, 0.10);
  }

  private pickHeroPose(state: RunState): HeroPoseKey {
    const r = state.runner;
    if (r.sliding) return 'slide';
    if (r.slashTimer > 0) return 'slash';
    if (!r.grounded) return 'jump';
    if (Math.abs(r.vx) < 1.2) return 'idle';
    return Math.sin(r.runPhase) >= 0 ? 'run1' : 'run2';
  }

  private drawHero(ctx: CanvasRenderingContext2D, state: RunState, p: WorldPalette, m: ViewportMetrics): void {
    const r = state.runner;
    const sx = worldToScreenX(r.x, state.camera, m);
    const sy = worldToScreenY(r.y, state.camera, m);
    const u = m.ppm;

    ctx.save();
    ctx.translate(sx, sy);

    // Soft radial contact shadow right under boots
    if (r.grounded || r.grinding) {
      const shR = u * (r.sliding ? 1.1 : 0.82);
      ctx.save();
      ctx.scale(1, 0.24);
      const sg = ctx.createRadialGradient(0, 6, 2, 0, 6, shR);
      sg.addColorStop(0, 'rgba(7,6,12,0.44)');
      sg.addColorStop(0.65, 'rgba(7,6,12,0.18)');
      sg.addColorStop(1, 'rgba(7,6,12,0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(0, 6, shR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (r.spinAngle > 0.01) {
      ctx.translate(0, -u * 1.1);
      ctx.rotate(-r.spinAngle);
      ctx.translate(0, u * 1.1);
    }
    ctx.rotate(-r.leanAngle * 0.65);
    ctx.scale(r.squashX, r.squashY);

    // Subtle Sunblade / Overdrive warm glow halo
    const auraR = (state.overdrive || r.slashTimer > 0 ? 1.8 : 1.35) * u;
    const aura = ctx.createRadialGradient(u * 0.25, -u * 1.15, 2, u * 0.25, -u * 1.15, auraR);
    aura.addColorStop(0, `${p.accentGlow}${state.overdrive || r.slashTimer > 0 ? '58' : '2E'}`);
    aura.addColorStop(1, `${p.accentGlow}00`);
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(u * 0.25, -u * 1.15, auraR, 0, Math.PI * 2);
    ctx.fill();

    if (r.invulnTimer > 0) {
      ctx.strokeStyle = p.accentGlow;
      ctx.lineWidth = 2.4;
      ctx.globalAlpha = Math.min(0.65, r.invulnTimer * 0.65);
      ctx.beginPath();
      ctx.arc(0, -u * 1.1, u * 1.25, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = Math.sin(state.time * 32) > 0 ? 1.0 : 0.65;
    }

    const pose = this.pickHeroPose(state);
    const img = this.art.heroImg[pose];
    const size = 2.72 * u * (r.slashTimer > 0 ? 1.07 : 1.0);
    const runBob =
      r.grounded && !r.sliding && !r.grinding && r.slashTimer <= 0
        ? Math.abs(Math.sin(r.runPhase)) * 0.085 * u
        : 0;
    const yOffset = r.sliding ? 0.14 * u : -runBob;

    if (isImageReady(img)) {
      // Feet are aligned at 0.94 down from top of the 512x512 sprite
      ctx.drawImage(img, -size * 0.48, -size * 0.94 + yOffset, size, size);
    }

    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D, state: RunState, m: ViewportMetrics): void {
    ctx.save();
    for (let i = 0; i < state.particles.length; i++) {
      const pt = state.particles[i];
      if (!pt.active) continue;
      const t = pt.life / pt.maxLife;
      const sx = worldToScreenX(pt.x, state.camera, m);
      const sy = worldToScreenY(pt.y, state.camera, m);
      const baseR = pt.kind === 'wind' ? pt.size * m.ppm * 0.075 : pt.size * m.ppm * 0.20;
      const r = Math.max(1.4, Math.min(pt.kind === 'wind' ? 4.2 : 10, baseR));
      const alpha = t * (pt.kind === 'dust' ? 0.44 : pt.kind === 'wind' ? 0.56 : 0.85);
      const g = ctx.createRadialGradient(sx, sy, 0.5, sx, sy, r * 2.1);
      g.addColorStop(0, '#FFFDF5');
      g.addColorStop(0.35, pt.color);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = alpha;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, r * 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
