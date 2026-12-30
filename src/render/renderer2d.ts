import type { RunState, ScenicLandmark, WorldStructure } from '../core/types.ts';
import {
  lerpHex,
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

function getActivePalette(state: RunState): WorldPalette {
  if (state.mode === 'endless' && !state.isTitleDemo) {
    return sampleEndlessPalette(state.skyCycle);
  }
  return WORLD_PALETTES[state.worldId];
}

export class Minimalist2DRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private cssW = 0;
  private cssH = 0;
  private dpr = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not acquire 2D canvas context');
    }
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
    const palette = getActivePalette(state);
    const cam = state.camera;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // Subtle camera shake offset (used sparingly on dash shatter / dive slam)
    const shakeX = cam.shake > 0 ? Math.sin(state.time * 58) * cam.shake * 7 : 0;
    const shakeY = cam.shake > 0 ? Math.cos(state.time * 67) * cam.shake * 5 : 0;
    ctx.translate(shakeX, shakeY);

    const metrics = getViewportMetrics(cam, w, h);

    // 1. Sky Gradient, Stars & Celestial Disc
    this.drawSky(ctx, w, h, state, palette);

    // 2. Parallax Atmospheric Ridges & Distant Architecture
    this.drawParallaxMountains(ctx, w, h, state, palette, 0.06, 0.56, 78, palette.farLayer, 1.0);
    this.drawLandmarks(ctx, state, palette, metrics, 'far');
    this.drawHorizonMist(ctx, w, h, palette, 0.34, 0.44);
    this.drawParallaxMountains(ctx, w, h, state, palette, 0.16, 0.67, 56, palette.midLayer, 1.0);
    this.drawLandmarks(ctx, state, palette, metrics, 'mid');
    this.drawHorizonMist(ctx, w, h, palette, 0.54, 0.24);

    // 3. Back-layer Structures (viaduct columns, arches, monoliths, sanctum finish gate)
    if (state.mode === 'stage' && state.stageLength > 0) {
      this.drawSanctumGate(ctx, state, palette, metrics);
    }
    for (let i = 0; i < state.structures.length; i++) {
      const s = state.structures[i];
      if (s.x + s.width < metrics.worldLeft - 6 || s.x > metrics.worldRight + 6) continue;
      if (s.kind === 'platform' || s.kind === 'arch' || s.kind === 'monolith' || s.kind === 'ribbon') {
        this.drawStructure(ctx, s, state, palette, metrics);
      }
    }

    // 4. Sculpted Foreground Terrain Spans
    this.drawTerrain(ctx, state, palette, metrics);

    // 5. Foreground Interactive Structures (Gates, Barriers, Hazards)
    for (let i = 0; i < state.structures.length; i++) {
      const s = state.structures[i];
      if (s.x + s.width < metrics.worldLeft - 4 || s.x > metrics.worldRight + 4) continue;
      if (s.kind === 'gate' || s.kind === 'barrier' || s.kind === 'hazard') {
        this.drawStructure(ctx, s, state, palette, metrics);
      }
    }

    // 6. Faceted Light Shards
    this.drawShards(ctx, state, palette, metrics);

    // 7. Flowing Verlet Scarf & Stylized Hero Silhouette
    this.drawScarf(ctx, state, palette, metrics);
    this.drawHero(ctx, state, palette, metrics);

    // 8. Ambient Dust, Sparks & Shatter Shards
    this.drawParticles(ctx, state, metrics);

    // 9. Subtle Luminous Pulse on Light Gate / Stage Completion
    if (state.lightPulse > 0.01) {
      ctx.fillStyle = palette.accentGlow;
      ctx.globalAlpha = state.lightPulse * 0.16;
      ctx.fillRect(-16, -16, w + 32, h + 32);
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  private drawSky(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    state: RunState,
    p: WorldPalette
  ): void {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, p.skyTop);
    grad.addColorStop(0.52, p.skyMid);
    grad.addColorStop(1, p.skyHorizon);
    ctx.fillStyle = grad;
    ctx.fillRect(-16, -16, w + 32, h + 32);

    // Subtle Starfield & Quiet Aurora in Twilight Observatory
    if (p.starAlpha > 0.02) {
      ctx.save();
      for (let i = 0; i < 42; i++) {
        const sx = ((i * 197.3) % 1000) / 1000 * w;
        const sy = ((i * 89.7) % 1000) / 1000 * h * 0.56;
        const twinkle = 0.55 + 0.45 * Math.sin(state.time * (1.2 + (i % 5) * 0.35) + i * 1.9);
        const r = i % 7 === 0 ? 1.8 : 1.1;
        ctx.fillStyle = '#FFFDF5';
        ctx.globalAlpha = p.starAlpha * twinkle * 0.78;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      // Gossamer aurora veil
      if (p.starAlpha > 0.45) {
        const auroraY = h * 0.24;
        const aGrad = ctx.createLinearGradient(0, auroraY - 60, 0, auroraY + 90);
        aGrad.addColorStop(0, 'rgba(127, 234, 224, 0)');
        aGrad.addColorStop(0.5, 'rgba(127, 234, 224, 0.11)');
        aGrad.addColorStop(1, 'rgba(127, 234, 224, 0)');
        ctx.fillStyle = aGrad;
        ctx.globalAlpha = p.starAlpha;
        ctx.beginPath();
        ctx.moveTo(0, auroraY + 80);
        for (let x = 0; x <= w; x += 40) {
          const wave = Math.sin(x * 0.004 + state.time * 0.35) * 28 + Math.cos(x * 0.009 - state.time * 0.22) * 14;
          ctx.lineTo(x, auroraY + wave);
        }
        ctx.lineTo(w, auroraY + 95);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Minimalist Sun / Moon Disc with Concentric Soft Halo
    const sunX = w * 0.74;
    const sunY = h * 0.26;
    const sunR = Math.min(w, h) * 0.068;

    const halo = ctx.createRadialGradient(sunX, sunY, sunR * 0.7, sunX, sunY, sunR * 3.8);
    halo.addColorStop(0, p.celestialGlow);
    halo.addColorStop(0.35, `${p.celestialGlow}44`);
    halo.addColorStop(1, `${p.celestialGlow}00`);
    ctx.save();
    ctx.globalAlpha = 0.65;
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR * 3.8, 0, Math.PI * 2);
    ctx.fill();

    // Subtle geometric astrolabe ring around the celestial body
    ctx.strokeStyle = p.celestial;
    ctx.globalAlpha = 0.16;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR * 1.65, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = 0.96;
    ctx.fillStyle = p.celestial;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Quiet drifting minimalist cloud bands
    ctx.save();
    ctx.fillStyle = p.skyHorizon;
    ctx.globalAlpha = 0.16;
    for (let i = 0; i < 4; i++) {
      const spanW = w * (0.24 + (i % 3) * 0.09);
      const speed = 6 + i * 3;
      const cx = ((w + spanW * 2) - ((state.time * speed + i * 340 + state.camera.x * 1.4) % (w + spanW * 2))) - spanW;
      const cy = h * (0.16 + i * 0.085);
      const ch = 10 + (i % 2) * 8;
      ctx.beginPath();
      ctx.roundRect(cx, cy, spanW, ch, ch * 0.5);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawParallaxMountains(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    state: RunState,
    _p: WorldPalette,
    parallax: number,
    baseHeightRatio: number,
    amp: number,
    color: string,
    alpha: number
  ): void {
    const scroll = state.camera.x * parallax * 16;
    const baseY = h * baseHeightRatio;
    ctx.save();
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(-16, h + 16);
    const step = 18;
    for (let sx = -16; sx <= w + 32; sx += step) {
      const wx = sx + scroll;
      const ridge =
        Math.sin(wx * 0.0042) * amp * 0.55 +
        Math.sin(wx * 0.0105 + 1.4) * amp * 0.30 +
        Math.cos(wx * 0.0021 - 0.7) * amp * 0.35;
      ctx.lineTo(sx, baseY + ridge);
    }
    ctx.lineTo(w + 32, h + 16);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawHorizonMist(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    p: WorldPalette,
    startRatio: number,
    strength: number
  ): void {
    const y0 = h * startRatio;
    const grad = ctx.createLinearGradient(0, y0, 0, h);
    grad.addColorStop(0, `${p.mist}00`);
    grad.addColorStop(0.55, p.mist);
    grad.addColorStop(1, `${p.mist}00`);
    ctx.save();
    ctx.globalAlpha = strength;
    ctx.fillStyle = grad;
    ctx.fillRect(-16, y0, w + 32, h - y0 + 16);
    ctx.restore();
  }

  private drawLandmarks(
    ctx: CanvasRenderingContext2D,
    state: RunState,
    p: WorldPalette,
    m: ViewportMetrics,
    layer: ScenicLandmark['layer']
  ): void {
    const parallax = layer === 'far' ? 0.24 : 0.45;
    const fill = layer === 'far' ? p.farLayer : p.midLayer;
    const baseScreenY = m.height * (layer === 'far' ? 0.62 : 0.72);

    ctx.save();
    ctx.fillStyle = fill;
    ctx.strokeStyle = p.skyHorizon;
    ctx.globalAlpha = layer === 'far' ? 0.72 : 0.88;

    for (let i = 0; i < state.landmarks.length; i++) {
      const lm = state.landmarks[i];
      if (lm.layer !== layer) continue;
      const sx = m.width * 0.5 + (lm.x - state.camera.x * parallax) * (m.ppm * (layer === 'far' ? 0.42 : 0.62));
      if (sx < -220 || sx > m.width + 220) continue;
      const sy = baseScreenY - (lm.y - state.camera.y * 0.15) * (m.ppm * 0.2);
      const u = m.ppm * lm.scale * (layer === 'far' ? 0.62 : 0.88);

      if (lm.kind === 'spire') {
        ctx.beginPath();
        ctx.moveTo(sx - u * 0.55, sy + u * 4);
        ctx.lineTo(sx - u * 0.14, sy - u * 3.8);
        ctx.lineTo(sx, sy - u * 4.7);
        ctx.lineTo(sx + u * 0.14, sy - u * 3.8);
        ctx.lineTo(sx + u * 0.55, sy + u * 4);
        ctx.closePath();
        ctx.fill();
      } else if (lm.kind === 'obelisk' || lm.kind === 'monolithPair') {
        const count = lm.kind === 'monolithPair' ? 2 : 1;
        for (let k = 0; k < count; k++) {
          const ox = sx + k * u * 1.4;
          const oh = k === 0 ? u * 4.2 : u * 3.1;
          ctx.beginPath();
          ctx.moveTo(ox - u * 0.35, sy + u * 4);
          ctx.lineTo(ox - u * 0.24, sy - oh);
          ctx.lineTo(ox, sy - oh - u * 0.5);
          ctx.lineTo(ox + u * 0.24, sy - oh);
          ctx.lineTo(ox + u * 0.35, sy + u * 4);
          ctx.closePath();
          ctx.fill();
        }
      } else if (lm.kind === 'ruinArch' || lm.kind === 'aqueduct') {
        const bays = lm.kind === 'aqueduct' ? 3 : 1;
        const bayW = u * 1.8;
        const topY = sy - u * 2.8;
        ctx.fillRect(sx - bayW * 0.5, topY, bayW * bays, u * 0.45);
        for (let b = 0; b <= bays; b++) {
          const px = sx - bayW * 0.5 + b * bayW;
          ctx.fillRect(px - u * 0.18, topY, u * 0.36, u * 6.8);
        }
      } else if (lm.kind === 'ring') {
        ctx.lineWidth = Math.max(2, u * 0.18);
        ctx.strokeStyle = fill;
        ctx.beginPath();
        ctx.arc(sx, sy - u * 1.9, u * 1.65, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawTerrain(
    ctx: CanvasRenderingContext2D,
    state: RunState,
    p: WorldPalette,
    m: ViewportMetrics
  ): void {
    const stepWorld = Math.max(0.45, (m.worldRight - m.worldLeft) / 90);

    for (let i = 0; i < state.spans.length; i++) {
      const span = state.spans[i];
      if (span.endX < m.worldLeft - 2 || span.startX > m.worldRight + 2) continue;

      const x0 = Math.max(span.startX, m.worldLeft - 2);
      const x1 = Math.min(span.endX, m.worldRight + 2);

      // Compute crest samples
      const pts: Array<{ sx: number; sy: number }> = [];
      for (let x = x0; x < x1; x += stepWorld) {
        const { y } = sampleSpan(span, x);
        pts.push({
          sx: worldToScreenX(x, state.camera, m),
          sy: worldToScreenY(y, state.camera, m),
        });
      }
      const endSample = sampleSpan(span, x1);
      pts.push({
        sx: worldToScreenX(x1, state.camera, m),
        sy: worldToScreenY(endSample.y, state.camera, m),
      });
      if (pts.length < 2) continue;

      // Ground body gradient
      let minSy = m.height;
      for (let k = 0; k < pts.length; k++) {
        if (pts[k].sy < minSy) minSy = pts[k].sy;
      }
      const bodyGrad = ctx.createLinearGradient(0, minSy, 0, m.height + 20);
      bodyGrad.addColorStop(0, p.terrainMain);
      bodyGrad.addColorStop(1, p.terrainDeep);

      ctx.beginPath();
      ctx.moveTo(pts[0].sx, m.height + 24);
      for (let k = 0; k < pts.length; k++) {
        ctx.lineTo(pts[k].sx, pts[k].sy);
      }
      ctx.lineTo(pts[pts.length - 1].sx, m.height + 24);
      ctx.closePath();
      ctx.fillStyle = bodyGrad;
      ctx.fill();

      // Subtle architectural strata ribbon just below the sunlit surface
      ctx.beginPath();
      for (let k = 0; k < pts.length; k++) {
        const off = 9;
        if (k === 0) ctx.moveTo(pts[k].sx, pts[k].sy + off);
        else ctx.lineTo(pts[k].sx, pts[k].sy + off);
      }
      ctx.strokeStyle = p.terrainDeep;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Crisp sunlit top crest stroke
      ctx.beginPath();
      for (let k = 0; k < pts.length; k++) {
        if (k === 0) ctx.moveTo(pts[k].sx, pts[k].sy);
        else ctx.lineTo(pts[k].sx, pts[k].sy);
      }
      ctx.strokeStyle = p.terrainCrest;
      ctx.lineWidth = Math.max(2.5, m.ppm * 0.12);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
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
      // Monument Valley viaduct: slender columns descending into mist + sunlit marble deck
      const colW = Math.max(6, m.ppm * 0.38);
      const colGrad = ctx.createLinearGradient(0, baseY, 0, m.height);
      colGrad.addColorStop(0, p.archShade);
      colGrad.addColorStop(1, `${p.mist}00`);
      ctx.fillStyle = colGrad;
      ctx.fillRect(x0 + colW * 0.9, baseY, colW, m.height - baseY + 12);
      ctx.fillRect(x1 - colW * 1.9, baseY, colW, m.height - baseY + 12);
      if (s.width > 11) {
        ctx.fillRect((x0 + x1) * 0.5 - colW * 0.5, baseY, colW, m.height - baseY + 12);
      }

      // Main deck face
      ctx.fillStyle = p.archFace;
      ctx.fillRect(x0, topY, sw, sh);
      // Shaded lower trim
      ctx.fillStyle = p.archShade;
      ctx.fillRect(x0, baseY - sh * 0.28, sw, sh * 0.28);
      // Sunlit top cap
      ctx.fillStyle = p.archTop;
      ctx.fillRect(x0, topY, sw, Math.max(3, sh * 0.24));
      return;
    }

    if (s.kind === 'arch') {
      const clearance = s.clearance ?? 1.18;
      const lintelBotY = worldToScreenY(s.y + clearance, state.camera, m);
      const lintelH = lintelBotY - topY;
      const pillarW = Math.max(6, m.ppm * 0.32);

      // Subtle back pillars framing the slideway (clearly open underneath!)
      ctx.save();
      ctx.fillStyle = p.archShade;
      ctx.globalAlpha = 0.72;
      ctx.fillRect(x0, lintelBotY, pillarW, baseY - lintelBotY + 8);
      ctx.fillRect(x1 - pillarW, lintelBotY, pillarW, baseY - lintelBotY + 8);
      ctx.restore();

      // Elevated temple lintel (slide under OR run over top!)
      ctx.fillStyle = p.archFace;
      ctx.fillRect(x0, topY, sw, lintelH);
      ctx.fillStyle = p.archShade;
      ctx.fillRect(x0, lintelBotY - Math.max(3, lintelH * 0.22), sw, Math.max(3, lintelH * 0.22));
      ctx.fillStyle = p.archTop;
      ctx.fillRect(x0, topY, sw, Math.max(3, lintelH * 0.22));
      return;
    }

    if (s.kind === 'ribbon') {
      const endY = s.endY ?? s.y;
      const startSy = worldToScreenY(s.y, state.camera, m);
      const endSy = worldToScreenY(endY, state.camera, m);
      const postW = Math.max(4, m.ppm * 0.18);

      // Twin architectural finials
      ctx.fillStyle = p.archFace;
      ctx.fillRect(x0 - postW * 0.5, startSy, postW, m.height - startSy + 10);
      ctx.fillRect(x1 - postW * 0.5, endSy, postW, m.height - endSy + 10);
      ctx.fillStyle = p.accentGlow;
      ctx.beginPath();
      ctx.arc(x0, startSy, postW * 0.9, 0, Math.PI * 2);
      ctx.arc(x1, endSy, postW * 0.9, 0, Math.PI * 2);
      ctx.fill();

      // Glowing catenary ribbon
      ctx.save();
      ctx.beginPath();
      const segs = 22;
      for (let k = 0; k <= segs; k++) {
        const wx = s.x + (s.width * k) / segs;
        const ry = sampleRibbonY(s.x, s.y, s.width, endY, wx).y;
        const px = worldToScreenX(wx, state.camera, m);
        const py = worldToScreenY(ry, state.camera, m);
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = p.accent;
      ctx.lineWidth = Math.max(4, m.ppm * 0.22);
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.4;
      ctx.stroke();

      ctx.strokeStyle = p.accentGlow;
      ctx.lineWidth = Math.max(2, m.ppm * 0.09);
      ctx.globalAlpha = 0.96;
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (s.kind === 'monolith') {
      // Tapered Observatory Wall-Kick Monolith with glowing launch chevrons on front face
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x0, baseY + 12);
      ctx.lineTo(x0 + sw * 0.06, topY + sh * 0.08);
      ctx.lineTo(x0 + sw * 0.5, topY);
      ctx.lineTo(x1 - sw * 0.06, topY + sh * 0.08);
      ctx.lineTo(x1, baseY + 12);
      ctx.closePath();
      ctx.fillStyle = p.archFace;
      ctx.fill();

      // Shaded right facet
      ctx.beginPath();
      ctx.moveTo(x0 + sw * 0.5, topY);
      ctx.lineTo(x1 - sw * 0.06, topY + sh * 0.08);
      ctx.lineTo(x1, baseY + 12);
      ctx.lineTo(x0 + sw * 0.5, baseY + 12);
      ctx.closePath();
      ctx.fillStyle = p.archShade;
      ctx.fill();

      // Glowing launch edge on front face (invites wall-kick)
      ctx.strokeStyle = s.triggered ? p.accentGlow : p.accent;
      ctx.lineWidth = Math.max(2.5, m.ppm * 0.1);
      ctx.beginPath();
      ctx.moveTo(x0 + 1, baseY - sh * 0.12);
      ctx.lineTo(x0 + sw * 0.06, topY + sh * 0.14);
      ctx.stroke();

      // Subtle upward geometric chevron etched into front face
      const cx = x0 + sw * 0.28;
      const pulse = 0.65 + 0.35 * Math.sin(state.time * 4.5);
      ctx.globalAlpha = pulse;
      ctx.strokeStyle = p.accentGlow;
      ctx.lineWidth = 1.6;
      for (let k = 0; k < 3; k++) {
        const cy = topY + sh * (0.28 + k * 0.2);
        ctx.beginPath();
        ctx.moveTo(cx - 5, cy + 4);
        ctx.lineTo(cx, cy - 3);
        ctx.lineTo(cx + 5, cy + 4);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (s.kind === 'gate') {
      const cx = (x0 + x1) * 0.5;
      const cy = (baseY + topY) * 0.5;
      const rx = Math.max(10, sw * 0.58);
      const ry = sh * 0.52;
      const pulse = 1 + 0.04 * Math.sin(state.time * 4.2 + s.id);

      ctx.save();
      // Soft radiant veil inside gate
      const gGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, ry * 1.15);
      gGrad.addColorStop(0, s.triggered ? `${p.accentGlow}55` : `${p.accentGlow}66`);
      gGrad.addColorStop(1, `${p.accent}00`);
      ctx.fillStyle = gGrad;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx * 1.8, ry * 1.15, 0, 0, Math.PI * 2);
      ctx.fill();

      // Geometric elongated diamond ring
      ctx.strokeStyle = s.triggered ? p.accentGlow : p.accent;
      ctx.lineWidth = Math.max(2.5, m.ppm * 0.1);
      ctx.globalAlpha = s.triggered ? 0.45 : 0.95;
      ctx.beginPath();
      ctx.moveTo(cx, cy - ry * pulse);
      ctx.lineTo(cx + rx * pulse, cy);
      ctx.lineTo(cx, cy + ry * pulse);
      ctx.lineTo(cx - rx * pulse, cy);
      ctx.closePath();
      ctx.stroke();

      // Inner delicate filament
      ctx.strokeStyle = p.accentGlow;
      ctx.lineWidth = 1.2;
      ctx.globalAlpha = s.triggered ? 0.25 : 0.72;
      ctx.beginPath();
      ctx.moveTo(cx, cy - ry * 0.72);
      ctx.lineTo(cx + rx * 0.58, cy);
      ctx.lineTo(cx, cy + ry * 0.72);
      ctx.lineTo(cx - rx * 0.58, cy);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (s.kind === 'barrier') {
      if (s.shattered) return;
      const cx = (x0 + x1) * 0.5;
      ctx.save();
      // Translucent faceted crystal obelisk (shatterable with Light Dash!)
      ctx.beginPath();
      ctx.moveTo(x0, baseY);
      ctx.lineTo(x0 + sw * 0.15, topY + sh * 0.2);
      ctx.lineTo(cx, topY);
      ctx.lineTo(x1 - sw * 0.15, topY + sh * 0.2);
      ctx.lineTo(x1, baseY);
      ctx.closePath();
      ctx.fillStyle = p.accent;
      ctx.globalAlpha = 0.48;
      ctx.fill();

      // Inner bright facet
      ctx.beginPath();
      ctx.moveTo(cx, topY);
      ctx.lineTo(x0 + sw * 0.15, topY + sh * 0.2);
      ctx.lineTo(cx, baseY);
      ctx.closePath();
      ctx.fillStyle = p.accentGlow;
      ctx.globalAlpha = 0.55;
      ctx.fill();

      ctx.strokeStyle = p.accentGlow;
      ctx.lineWidth = 1.8;
      ctx.globalAlpha = 0.92;
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (s.kind === 'hazard') {
      // Unmistakable dark geometric obsidian thorns with subtle crimson edge highlight
      ctx.save();
      const spikes = [
        { ox: 0.22, w: 0.38, h: 0.74 },
        { ox: 0.50, w: 0.48, h: 1.0 },
        { ox: 0.78, w: 0.36, h: 0.68 },
      ];
      for (const sp of spikes) {
        const px = x0 + sw * sp.ox;
        const pw = sw * sp.w * 0.5;
        const py = baseY - sh * sp.h;
        ctx.beginPath();
        ctx.moveTo(px - pw, baseY + 3);
        ctx.lineTo(px, py);
        ctx.lineTo(px + pw, baseY + 3);
        ctx.closePath();
        ctx.fillStyle = p.hazard;
        ctx.fill();

        // Crisp crimson rim on left sunlit edge
        ctx.beginPath();
        ctx.moveTo(px - pw, baseY + 1);
        ctx.lineTo(px, py);
        ctx.strokeStyle = p.hazardGlow;
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawSanctumGate(
    ctx: CanvasRenderingContext2D,
    state: RunState,
    p: WorldPalette,
    m: ViewportMetrics
  ): void {
    const gx = state.stageLength;
    if (gx < m.worldLeft - 10 || gx > m.worldRight + 10) return;
    const sx = worldToScreenX(gx, state.camera, m);
    const ground = state.spans.find((sp) => gx >= sp.startX && gx <= sp.endX);
    const gy = ground ? sampleSpan(ground, gx).y : 0;
    const baseY = worldToScreenY(gy, state.camera, m);
    const gateH = m.ppm * 7.2;
    const colW = m.ppm * 0.65;

    ctx.save();
    // Ascending celestial sky beam
    const beam = ctx.createLinearGradient(sx, baseY, sx, 0);
    beam.addColorStop(0, `${p.accentGlow}66`);
    beam.addColorStop(1, `${p.accentGlow}00`);
    ctx.fillStyle = beam;
    ctx.fillRect(sx - m.ppm * 1.1, 0, m.ppm * 2.2, baseY);

    // Twin tapered Sanctum obelisks
    ctx.fillStyle = p.archFace;
    ctx.fillRect(sx - m.ppm * 1.4, baseY - gateH, colW, gateH + 20);
    ctx.fillRect(sx + m.ppm * 0.75, baseY - gateH, colW, gateH + 20);

    // Crown arch lintel
    ctx.fillStyle = p.archTop;
    ctx.fillRect(sx - m.ppm * 1.7, baseY - gateH - m.ppm * 0.65, m.ppm * 3.4, m.ppm * 0.65);

    // Floating sanctum diamond
    const cy = baseY - gateH * 0.55 + Math.sin(state.time * 2.4) * 6;
    const dr = m.ppm * 0.55;
    ctx.fillStyle = p.accentGlow;
    ctx.beginPath();
    ctx.moveTo(sx, cy - dr * 1.4);
    ctx.lineTo(sx + dr, cy);
    ctx.lineTo(sx, cy + dr * 1.4);
    ctx.lineTo(sx - dr, cy);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawShards(
    ctx: CanvasRenderingContext2D,
    state: RunState,
    p: WorldPalette,
    m: ViewportMetrics
  ): void {
    ctx.save();
    for (let i = 0; i < state.shards.length; i++) {
      const sh = state.shards[i];
      if (sh.collected && sh.collectAnim >= 1) continue;
      if (sh.x < m.worldLeft - 2 || sh.x > m.worldRight + 2) continue;

      const bob = Math.sin(state.time * 3.6 + sh.phase) * 0.14;
      const sx = worldToScreenX(sh.x, state.camera, m);
      const sy = worldToScreenY(sh.y + bob, state.camera, m);
      const r = m.ppm * 0.28 * (sh.collected ? 1 + sh.collectAnim * 0.8 : 1);
      const alpha = sh.collected ? 1 - sh.collectAnim : 1;

      ctx.globalAlpha = alpha * 0.34;
      ctx.fillStyle = p.accentGlow;
      ctx.beginPath();
      ctx.arc(sx, sy, r * 1.9, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.accent;
      ctx.beginPath();
      ctx.moveTo(sx, sy - r * 1.35);
      ctx.lineTo(sx + r * 0.82, sy);
      ctx.lineTo(sx, sy + r * 1.35);
      ctx.lineTo(sx - r * 0.82, sy);
      ctx.closePath();
      ctx.fill();

      // Sunlit upper-left diamond facet
      ctx.fillStyle = p.accentGlow;
      ctx.beginPath();
      ctx.moveTo(sx, sy - r * 1.35);
      ctx.lineTo(sx, sy + r * 1.35);
      ctx.lineTo(sx - r * 0.82, sy);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private drawScarf(
    ctx: CanvasRenderingContext2D,
    state: RunState,
    p: WorldPalette,
    m: ViewportMetrics
  ): void {
    const scarf = state.scarf;
    if (scarf.length < 2) return;
    const scarfColor = lerpHex(p.scarfBase, p.scarfFlow, state.flow);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Soft flow halo behind the scarf when Flow is elevated
    if (state.flow > 0.3) {
      ctx.beginPath();
      for (let i = 0; i < scarf.length; i++) {
        const sx = worldToScreenX(scarf[i].x, state.camera, m);
        const sy = worldToScreenY(scarf[i].y, state.camera, m);
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.strokeStyle = p.accentGlow;
      ctx.globalAlpha = (state.flow - 0.3) * 0.42;
      ctx.lineWidth = Math.max(6, m.ppm * 0.34);
      ctx.stroke();
    }

    // Tapered silk ribbon segments
    ctx.globalAlpha = 0.96;
    ctx.strokeStyle = scarfColor;
    for (let i = 1; i < scarf.length; i++) {
      const a = scarf[i - 1];
      const b = scarf[i];
      const t = i / scarf.length;
      ctx.lineWidth = Math.max(1.5, m.ppm * (0.21 * (1 - t * 0.72)));
      ctx.beginPath();
      ctx.moveTo(worldToScreenX(a.x, state.camera, m), worldToScreenY(a.y, state.camera, m));
      ctx.lineTo(worldToScreenX(b.x, state.camera, m), worldToScreenY(b.y, state.camera, m));
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawHero(
    ctx: CanvasRenderingContext2D,
    state: RunState,
    p: WorldPalette,
    m: ViewportMetrics
  ): void {
    const r = state.runner;
    const sx = worldToScreenX(r.x, state.camera, m);
    const sy = worldToScreenY(r.y, state.camera, m);
    const u = m.ppm;

    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(-r.leanAngle);
    ctx.scale(r.squashX, r.squashY);

    // Light Dash luminous wake
    if (r.dashing) {
      const streak = ctx.createLinearGradient(-u * 2.2, -u * 0.8, 0, -u * 0.8);
      streak.addColorStop(0, `${p.accentGlow}00`);
      streak.addColorStop(1, `${p.accentGlow}AA`);
      ctx.fillStyle = streak;
      ctx.beginPath();
      ctx.moveTo(-u * 2.2, -u * 0.85);
      ctx.lineTo(u * 0.35, -u * 1.45);
      ctx.lineTo(u * 0.35, -u * 0.25);
      ctx.closePath();
      ctx.fill();
    }

    if (r.sliding) {
      // Sleek low crouch-slide silhouette
      ctx.fillStyle = p.heroBody;
      ctx.beginPath();
      ctx.moveTo(-u * 0.52, -u * 0.04);
      ctx.lineTo(-u * 0.12, -u * 0.72);
      ctx.lineTo(u * 0.38, -u * 0.52);
      ctx.lineTo(u * 0.54, -u * 0.04);
      ctx.closePath();
      ctx.fill();

      // Head
      ctx.beginPath();
      ctx.arc(u * 0.06, -u * 0.68, u * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    // Animated minimalist stride legs
    const stride = r.grounded ? Math.sin(r.runPhase) : 0.45;
    ctx.strokeStyle = p.heroBody;
    ctx.lineWidth = Math.max(2.4, u * 0.13);
    ctx.lineCap = 'round';

    ctx.beginPath();
    ctx.moveTo(0, -u * 0.55);
    ctx.lineTo(stride * u * 0.34, -u * 0.04);
    ctx.moveTo(0, -u * 0.55);
    ctx.lineTo(-stride * u * 0.34, -u * 0.04);
    ctx.stroke();

    // Sculpted Alto / Journey hooded traveler cloak silhouette
    ctx.fillStyle = p.heroBody;
    ctx.beginPath();
    ctx.moveTo(-u * 0.36, -u * 0.36);
    ctx.quadraticCurveTo(-u * 0.22, -u * 1.18, 0, -u * 1.32);
    ctx.quadraticCurveTo(u * 0.24, -u * 1.18, u * 0.32, -u * 0.42);
    ctx.quadraticCurveTo(0, -u * 0.32, -u * 0.36, -u * 0.36);
    ctx.closePath();
    ctx.fill();

    // Pointed geometric traveler hood
    ctx.beginPath();
    ctx.arc(u * 0.03, -u * 1.42, u * 0.21, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-u * 0.06, -u * 1.56);
    ctx.lineTo(-u * 0.26, -u * 1.44);
    ctx.lineTo(u * 0.04, -u * 1.28);
    ctx.closePath();
    ctx.fill();

    // Delicate luminous rim on cloak collar (ties hero to Flow state)
    ctx.strokeStyle = lerpHex(p.scarfBase, p.accentGlow, state.flow);
    ctx.lineWidth = Math.max(1.5, u * 0.07);
    ctx.beginPath();
    ctx.moveTo(-u * 0.16, -u * 1.18);
    ctx.quadraticCurveTo(u * 0.04, -u * 1.1, u * 0.22, -u * 1.18);
    ctx.stroke();

    ctx.restore();
  }

  private drawParticles(
    ctx: CanvasRenderingContext2D,
    state: RunState,
    m: ViewportMetrics
  ): void {
    ctx.save();
    for (let i = 0; i < state.particles.length; i++) {
      const pt = state.particles[i];
      if (!pt.active) continue;
      const t = pt.life / pt.maxLife;
      const sx = worldToScreenX(pt.x, state.camera, m);
      const sy = worldToScreenY(pt.y, state.camera, m);

      ctx.globalAlpha = t * (pt.kind === 'dust' ? 0.52 : 0.88);
      if (pt.kind === 'ring') {
        const radius = (pt.size + (1 - t) * 2.6) * m.ppm;
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = Math.max(1.5, t * 3.5);
        ctx.beginPath();
        ctx.arc(sx, sy, radius, 0, Math.PI * 2);
        ctx.stroke();
      } else if (pt.kind === 'shard') {
        const r = pt.size * m.ppm * t;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.moveTo(sx, sy - r);
        ctx.lineTo(sx + r * 0.7, sy);
        ctx.lineTo(sx, sy + r);
        ctx.lineTo(sx - r * 0.7, sy);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(1.2, pt.size * m.ppm * (0.4 + 0.6 * t)), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}
