import type { RunState, ScenicLandmark, WorldEnemy, WorldStructure } from '../core/types.ts';
import { sampleGhostAt } from '../core/physics.ts';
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

function ridgedPeak(wx: number, seed: number, amp: number): number {
  const n1 = 1 - Math.abs(Math.sin(wx * 0.0044 + seed * 1.9));
  const n2 = 1 - Math.abs(Math.sin(wx * 0.0108 + seed * 3.3 + 0.7));
  const n3 = 1 - Math.abs(Math.cos(wx * 0.022 - seed * 2.1));
  return (Math.pow(n1, 1.65) * 0.60 + Math.pow(n2, 1.8) * 0.28 + Math.pow(n3, 1.45) * 0.14) * amp;
}

/**
 * Overhauled High-Contrast Illustrated 2D Renderer (Ori × Alto's Odyssey × Dead Cells):
 * Faceted sunlit/shaded coastal mountains, painted backlit clouds, animated multi-stream
 * waterfalls, carved arched stone viaducts with connected Greek-key frieze, lush hanging vines,
 * glowing coral-gold energy grind rails, multi-plate Scarab, Winged Sanctum Guardian,
 * sculpted hooded warrior with curved Sunblade polygon, and silky smooth quadratic-ribbon twin scarf.
 */
export class Minimalist2DRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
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

    // 1. Rich Sky, Stars, Ringed Planet, Aurora, God-Rays & Painted Clouds
    this.drawSky(ctx, w, h, state, p);

    // 2. Faceted Sunlit/Shaded Mountain Ranges + Distant Aqueducts & Waterfalls
    const farLit = p.id === 'dunes' ? '#D67D4B' : p.id === 'sanctum' ? '#5897AC' : '#2C4C70';
    const midLit = p.id === 'dunes' ? '#9C4D35' : p.id === 'sanctum' ? '#36687E' : '#1E3454';
    this.drawFacetedRange(ctx, w, h, state, 0.04, 0.67, 165, 1.1, p.farLayer, farLit, 0.92);
    this.drawLandmarks(ctx, state, p, m, 'far');
    this.drawFacetedRange(ctx, w, h, state, 0.11, 0.73, 128, 2.7, p.midLayer, midLit, 0.98);
    this.drawLandmarks(ctx, state, p, m, 'mid');
    this.drawBirds(ctx, state, p, m);
    this.drawDarkSea(ctx, w, h, state, p, m);

    // 3. Back Structures & Sanctum Finish Gate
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

    // 4. Sculpted Foreground Stone Viaduct Terrain + Arches + Hanging Vines
    this.drawTerrain(ctx, state, p, m);

    // 5. Interactive Foreground Structures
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

    // 6. Faceted Shards
    this.drawShards(ctx, state, p, m);

    // 7. Illustrated Enemies & Energy Orbs
    this.drawEnemies(ctx, state, p, m);
    this.drawOrbs(ctx, state, p, m);

    // 8. Ghost Companion, Afterimages, Silky Quadratic Ribbon Scarf & Sculpted Warrior
    this.drawGhostCompanion(ctx, state, p, m);
    this.drawAfterimages(ctx, state, p, m);
    this.drawScarf(ctx, state, p, m);
    this.drawHero(ctx, state, p, m);

    // 9. Slash / Parry / Slam VFX Arcs & Delicate Leaves/Motes
    this.drawSlashes(ctx, state, m);
    this.drawParticles(ctx, state, p, m);

    // 10. Foreground Corner Fern Fronds
    this.drawForegroundFoliage(ctx, w, h, p);

    // 11. Subtle Vignette & Luminous Pulse
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, h * 0.34, w * 0.5, h * 0.5, w * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(5,6,14,0.34)');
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

  private drawSky(ctx: CanvasRenderingContext2D, w: number, h: number, state: RunState, p: WorldPalette): void {
    const g = ctx.createLinearGradient(0, 0, 0, h * 0.86);
    g.addColorStop(0, p.skyTop);
    g.addColorStop(0.52, p.skyMid);
    g.addColorStop(1, p.skyHorizon);
    ctx.fillStyle = g;
    ctx.fillRect(-32, -32, w + 64, h + 64);

    if (p.starAlpha > 0.05) {
      ctx.save();
      for (let i = 0; i < 72; i++) {
        const sx = (((i * 197.3) % 1000) / 1000) * w;
        const sy = (((i * 89.7) % 1000) / 1000) * h * 0.52;
        const tw = 0.5 + 0.5 * Math.sin(state.time * (1.6 + (i % 5) * 0.4) + i);
        ctx.fillStyle = '#FFFDF5';
        ctx.globalAlpha = p.starAlpha * tw * 0.85;
        ctx.beginPath();
        ctx.arc(sx, sy, i % 7 === 0 ? 1.8 : 1.0, 0, Math.PI * 2);
        ctx.fill();
      }
      if (p.starAlpha > 0.45) {
        // Ringed Planet
        const px = w * 0.25;
        const py = h * 0.24;
        const pr = Math.min(w, h) * 0.095;
        ctx.strokeStyle = p.accentGlow;
        ctx.lineWidth = Math.max(4, pr * 0.14);
        ctx.globalAlpha = 0.26 * p.starAlpha;
        ctx.beginPath();
        ctx.ellipse(px, py, pr * 2.15, pr * 0.42, -0.24, Math.PI, Math.PI * 2);
        ctx.stroke();

        const pg = ctx.createRadialGradient(px + pr * 0.38, py - pr * 0.3, pr * 0.1, px, py, pr * 1.1);
        pg.addColorStop(0, '#4F98AD');
        pg.addColorStop(0.45, '#183C5A');
        pg.addColorStop(1, '#060D1E');
        ctx.globalAlpha = 0.96 * p.starAlpha;
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#7ED6E6';
        ctx.lineWidth = Math.max(5, pr * 0.15);
        ctx.globalAlpha = 0.54 * p.starAlpha;
        ctx.beginPath();
        ctx.ellipse(px, py, pr * 2.15, pr * 0.42, -0.24, 0, Math.PI);
        ctx.stroke();

        // Sweeping Vertical-Curtain Aurora
        const ay = h * 0.22;
        for (let band = 0; band < 2; band++) {
          const bOff = band * 52;
          const ag = ctx.createLinearGradient(0, ay - 90 + bOff, 0, ay + 110 + bOff);
          ag.addColorStop(0, 'rgba(90,70,255,0)');
          ag.addColorStop(0.48, band === 0 ? 'rgba(20,245,180,0.34)' : 'rgba(60,210,245,0.22)');
          ag.addColorStop(0.85, 'rgba(80,95,255,0.16)');
          ag.addColorStop(1, 'rgba(20,245,180,0)');
          ctx.fillStyle = ag;
          ctx.globalAlpha = p.starAlpha;
          ctx.beginPath();
          ctx.moveTo(w * 0.30, ay + 115 + bOff);
          for (let x = w * 0.30; x <= w + 20; x += 28) {
            const wy = ay - 26 + bOff + Math.sin(x * 0.006 + state.time * 0.35 + band * 1.4) * 32;
            ctx.lineTo(x, wy);
          }
          ctx.lineTo(w + 20, ay + 115 + bOff);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.restore();
    }

    const sunX = w * 0.62;
    const sunY = h * 0.44;
    const sunR = Math.min(w, h) * 0.062;
    const dayWeight = p.starAlpha > 0.45 ? 0 : 1;

    ctx.save();
    if (dayWeight > 0) {
      // Dramatic warm-gold crepuscular god-rays
      for (let i = 0; i < 9; i++) {
        const ang = -Math.PI * 0.90 + i * 0.21 + Math.sin(state.time * 0.16 + i) * 0.02;
        const rLen = Math.max(w, h) * 1.15;
        const rg = ctx.createLinearGradient(
          sunX,
          sunY,
          sunX + Math.cos(ang) * rLen * 0.65,
          sunY + Math.sin(ang) * rLen * 0.65
        );
        rg.addColorStop(0, `${p.celestialGlow}26`);
        rg.addColorStop(1, `${p.celestialGlow}00`);
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.moveTo(sunX, sunY);
        ctx.lineTo(sunX + Math.cos(ang - 0.04) * rLen, sunY + Math.sin(ang - 0.04) * rLen);
        ctx.lineTo(sunX + Math.cos(ang + 0.04) * rLen, sunY + Math.sin(ang + 0.04) * rLen);
        ctx.closePath();
        ctx.fill();
      }

      const halo = ctx.createRadialGradient(sunX, sunY, sunR * 0.4, sunX, sunY, sunR * 4.5);
      halo.addColorStop(0, p.celestialGlow);
      halo.addColorStop(0.32, `${p.celestialGlow}55`);
      halo.addColorStop(1, `${p.celestialGlow}00`);
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR * 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 0.96;
      ctx.fillStyle = p.celestial;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Layered Painted Backlit Cumulus Clouds (organic silhouettes, zero harsh ovals)
    const cloudDefs = [
      { ox: 0, yR: 0.14, wR: 0.24, h: 36, spd: 4.5 },
      { ox: 280, yR: 0.23, wR: 0.19, h: 28, spd: 6.0 },
      { ox: 640, yR: 0.16, wR: 0.28, h: 42, spd: 3.8 },
      { ox: 980, yR: 0.29, wR: 0.21, h: 26, spd: 5.2 },
    ];
    for (let i = 0; i < cloudDefs.length; i++) {
      const cd = cloudDefs[i];
      const cw = w * cd.wR;
      const cx = ((w + cw * 1.8) - ((state.time * cd.spd + cd.ox + state.camera.x * 1.4) % (w + cw * 1.8))) - cw * 0.9;
      const cy = h * cd.yR;
      const cg = ctx.createLinearGradient(cx, cy - cd.h, cx, cy + cd.h * 0.55);
      cg.addColorStop(0, p.starAlpha > 0.45 ? '#264463' : p.skyMid);
      cg.addColorStop(0.68, p.starAlpha > 0.45 ? '#3B6D88' : p.skyHorizon);
      cg.addColorStop(1, p.celestialGlow);

      ctx.fillStyle = cg;
      ctx.globalAlpha = p.starAlpha > 0.45 ? 0.14 : 0.46;
      ctx.beginPath();
      ctx.moveTo(cx, cy + cd.h * 0.22);
      ctx.bezierCurveTo(cx + cw * 0.05, cy - cd.h * 0.35, cx + cw * 0.20, cy - cd.h * 0.45, cx + cw * 0.28, cy - cd.h * 0.16);
      ctx.bezierCurveTo(cx + cw * 0.38, cy - cd.h * 0.95, cx + cw * 0.62, cy - cd.h * 0.92, cx + cw * 0.70, cy - cd.h * 0.22);
      ctx.bezierCurveTo(cx + cw * 0.80, cy - cd.h * 0.52, cx + cw * 0.96, cy - cd.h * 0.25, cx + cw, cy + cd.h * 0.22);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private drawFacetedRange(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    state: RunState,
    parallax: number,
    baseYRatio: number,
    amp: number,
    seed: number,
    shadeColor: string,
    litColor: string,
    alpha: number
  ): void {
    const scroll = state.camera.x * parallax * 18;
    const baseY = h * baseYRatio;
    const step = 18;

    ctx.save();
    ctx.globalAlpha = alpha;
    // Shadow silhouette mass
    ctx.fillStyle = shadeColor;
    ctx.beginPath();
    ctx.moveTo(-24, h + 24);
    for (let sx = -24; sx <= w + 40; sx += step) {
      ctx.lineTo(sx, baseY - ridgedPeak(sx + scroll, seed, amp));
    }
    ctx.lineTo(w + 40, h + 24);
    ctx.closePath();
    ctx.fill();

    // Sun-facing cliff slope facets (light from right-rear!)
    ctx.fillStyle = litColor;
    for (let sx = -24; sx < w + 40; sx += step) {
      const y0 = baseY - ridgedPeak(sx + scroll, seed, amp);
      const y1 = baseY - ridgedPeak(sx + step + scroll, seed, amp);
      if (y1 > y0) {
        // Right-facing slope catches sunlight / aurora glow
        ctx.globalAlpha = alpha * 0.55;
        ctx.beginPath();
        ctx.moveTo(sx, y0);
        ctx.lineTo(sx + step, y1);
        ctx.lineTo(sx + step + 6, h + 16);
        ctx.lineTo(sx - 10, h + 16);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Soft mist fade at base of mountain range
    const mg = ctx.createLinearGradient(0, baseY - amp * 0.25, 0, baseY + amp * 0.35);
    mg.addColorStop(0, `${shadeColor}00`);
    mg.addColorStop(1, `${shadeColor}CC`);
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = mg;
    ctx.fillRect(-24, baseY - amp * 0.25, w + 48, amp * 0.65);
    ctx.restore();
  }

  private drawDarkSea(ctx: CanvasRenderingContext2D, w: number, h: number, state: RunState, p: WorldPalette, m: ViewportMetrics): void {
    let minY = state.camera.y - 4;
    for (let i = 0; i < state.spans.length; i++) {
      const sp = state.spans[i];
      if (sp.endX < m.worldLeft - 4 || sp.startX > m.worldRight + 4) continue;
      for (const k of sp.knots) if (k.y < minY) minY = k.y;
    }
    const seaY = worldToScreenY(Math.min(minY - 2.6, state.camera.y - 6.8), state.camera, m);
    if (seaY >= h + 16) return;
    ctx.save();
    const g = ctx.createLinearGradient(0, seaY, 0, h);
    if (p.id === 'dunes') {
      g.addColorStop(0, '#B85A34');
      g.addColorStop(0.5, '#6B2F22');
      g.addColorStop(1, '#261116');
    } else if (p.id === 'observatory') {
      g.addColorStop(0, '#12324F');
      g.addColorStop(0.45, '#091B33');
      g.addColorStop(1, '#040914');
    } else {
      g.addColorStop(0, '#2B6E8C');
      g.addColorStop(0.45, '#133C54');
      g.addColorStop(1, '#091E2B');
    }
    ctx.globalAlpha = 0.90;
    ctx.fillStyle = g;
    ctx.fillRect(-24, seaY, w + 48, h - seaY + 24);

    if (p.id !== 'dunes') {
      ctx.fillStyle = p.celestialGlow;
      for (let k = 0; k < 10; k++) {
        const ry = seaY + 6 + k * 14;
        if (ry > h) break;
        const rw = (90 - k * 6) + Math.sin(state.time * 3.2 + k * 1.9) * 18;
        ctx.globalAlpha = 0.28 - k * 0.022;
        ctx.fillRect(w * 0.62 - rw * 0.5, ry, rw, 2.2);
      }
    }
    ctx.restore();
  }

  private drawBirds(ctx: CanvasRenderingContext2D, state: RunState, p: WorldPalette, m: ViewportMetrics): void {
    ctx.save();
    ctx.strokeStyle = p.heroBody;
    ctx.globalAlpha = 0.56;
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

  private drawLandmarks(
    ctx: CanvasRenderingContext2D,
    state: RunState,
    p: WorldPalette,
    m: ViewportMetrics,
    layer: ScenicLandmark['layer']
  ): void {
    if (layer === 'fore') return;
    const parallax = layer === 'far' ? 0.22 : 0.44;
    const fill = layer === 'far' ? p.farLayer : p.midLayer;
    const baseScreenY = m.height * (layer === 'far' ? 0.66 : 0.74);

    ctx.save();
    for (let i = 0; i < state.landmarks.length; i++) {
      const lm = state.landmarks[i];
      if (lm.layer !== layer) continue;
      const sx = m.width * 0.5 + (lm.x - state.camera.x * parallax) * (m.ppm * (layer === 'far' ? 0.44 : 0.64));
      if (sx < -260 || sx > m.width + 260) continue;
      const sy = baseScreenY - (lm.y - state.camera.y * 0.15) * (m.ppm * 0.18);
      const u = m.ppm * lm.scale * (layer === 'far' ? 0.64 : 0.90);

      ctx.fillStyle = fill;
      ctx.globalAlpha = layer === 'far' ? 0.88 : 0.95;

      if (lm.kind === 'aqueduct' || lm.kind === 'ruinArch') {
        const bays = lm.kind === 'aqueduct' ? 4 : 2;
        const bw = u * 1.9;
        const totalW = bw * bays;
        const topY = sy - u * 3.1;
        // Solid bridge mass with true semicircular arch cutouts via evenodd fill!
        ctx.beginPath();
        ctx.rect(sx - totalW * 0.5, topY, totalW, u * 7.8);
        for (let b = 0; b < bays; b++) {
          const cx = sx - totalW * 0.5 + b * bw + bw * 0.5;
          const r = bw * 0.34;
          ctx.moveTo(cx - r, topY + u * 7.8);
          ctx.lineTo(cx - r, topY + u * 1.7);
          ctx.arc(cx, topY + u * 1.7, r, Math.PI, 0, false);
          ctx.lineTo(cx + r, topY + u * 7.8);
          ctx.closePath();
        }
        ctx.fill('evenodd');
        // Subtle sunlit cornice highlight
        ctx.fillStyle = p.skyHorizon;
        ctx.globalAlpha = layer === 'far' ? 0.25 : 0.34;
        ctx.fillRect(sx - totalW * 0.5, topY, totalW, Math.max(2, u * 0.16));
      } else if (lm.kind === 'templeDome') {
        ctx.fillRect(sx - u * 1.35, sy - u * 1.9, u * 2.7, u * 5.8);
        ctx.beginPath();
        ctx.arc(sx, sy - u * 1.9, u * 1.15, Math.PI, 0);
        ctx.fill();
        ctx.fillRect(sx - u * 0.08, sy - u * 3.8, u * 0.16, u * 0.9);
        ctx.fillStyle = p.accentGlow;
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.arc(sx, sy - u * 0.75, u * 0.18, 0, Math.PI * 2);
        ctx.fill();
      } else if (lm.kind === 'waterfall') {
        // Rocky cliff frame + animated multi-stream cascading waterfall + mist spray at base!
        ctx.fillRect(sx - u * 1.5, sy - u * 3.0, u * 3.0, u * 7.8);
        const wGrad = ctx.createLinearGradient(sx, sy - u * 2.6, sx, sy + u * 4.5);
        wGrad.addColorStop(0, p.id === 'sanctum' ? '#D6FBFF' : p.celestialGlow);
        wGrad.addColorStop(0.55, p.id === 'sanctum' ? '#6EE2F0' : '#85C7DE');
        wGrad.addColorStop(1, 'rgba(130,230,245,0)');
        ctx.fillStyle = wGrad;
        ctx.globalAlpha = 0.78;
        ctx.fillRect(sx - u * 0.65, sy - u * 2.6, u * 1.3, u * 7.1);
        // Animated vertical foam streaks
        ctx.fillStyle = '#FFFFFF';
        ctx.globalAlpha = 0.42;
        for (let s = 0; s < 4; s++) {
          const fy = ((state.time * 48 + s * 22) % (u * 5.2));
          ctx.fillRect(sx - u * 0.52 + s * u * 0.30, sy - u * 2.4 + fy, Math.max(1.5, u * 0.08), u * 0.9);
        }
        // Soft waterfall base mist plume
        const mist = ctx.createRadialGradient(sx, sy + u * 3.6, 2, sx, sy + u * 3.6, u * 1.65);
        mist.addColorStop(0, 'rgba(225,250,255,0.48)');
        mist.addColorStop(1, 'rgba(225,250,255,0)');
        ctx.fillStyle = mist;
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.arc(sx, sy + u * 3.6, u * 1.65, 0, Math.PI * 2);
        ctx.fill();
      } else if (lm.kind === 'astrolabe' || lm.kind === 'ring') {
        ctx.strokeStyle = fill;
        ctx.lineWidth = Math.max(2, u * 0.14);
        ctx.beginPath();
        ctx.arc(sx, sy - u * 2.2, u * 1.75, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(sx - u * 0.40, sy + u * 4.5);
        ctx.lineTo(sx - u * 0.25, sy - u * 3.6);
        ctx.lineTo(sx, sy - u * 4.4);
        ctx.lineTo(sx + u * 0.25, sy - u * 3.6);
        ctx.lineTo(sx + u * 0.40, sy + u * 4.5);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /** Draws a clean connected recessed temple Greek-key frieze band (zero broken PPP glyphs!). */
  private drawKeyFrieze(
    ctx: CanvasRenderingContext2D,
    x0: number,
    x1: number,
    y: number,
    h: number,
    color: string,
    highlight: string
  ): void {
    const unit = 16;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.globalAlpha = 0.56;
    ctx.beginPath();
    // Continuous top & bottom rails
    ctx.moveTo(x0, y);
    ctx.lineTo(x1, y);
    ctx.moveTo(x0, y + h);
    ctx.lineTo(x1, y + h);
    // Connected meander steps
    for (let x = x0; x < x1 - unit; x += unit) {
      ctx.moveTo(x, y + h - 3);
      ctx.lineTo(x + 3, y + h - 3);
      ctx.lineTo(x + 3, y + 3);
      ctx.lineTo(x + unit - 3, y + 3);
      ctx.lineTo(x + unit - 3, y + h - 5);
      ctx.lineTo(x + 7, y + h - 5);
      ctx.lineTo(x + 7, y + 6);
      ctx.lineTo(x + unit - 6, y + 6);
    }
    ctx.stroke();

    ctx.strokeStyle = highlight;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.25;
    ctx.beginPath();
    ctx.moveTo(x0, y + 1);
    ctx.lineTo(x1, y + 1);
    ctx.stroke();
    ctx.restore();
  }

  private drawTerrain(ctx: CanvasRenderingContext2D, state: RunState, p: WorldPalette, m: ViewportMetrics): void {
    const step = Math.max(0.45, (m.worldRight - m.worldLeft) / 96);
    for (let i = 0; i < state.spans.length; i++) {
      const span = state.spans[i];
      if (span.endX < m.worldLeft - 2 || span.startX > m.worldRight + 2) continue;
      const x0 = Math.max(span.startX, m.worldLeft - 2);
      const x1 = Math.min(span.endX, m.worldRight + 2);
      const pts: Array<{ wx: number; sx: number; sy: number }> = [];
      for (let x = x0; x < x1; x += step) {
        pts.push({
          wx: x,
          sx: worldToScreenX(x, state.camera, m),
          sy: worldToScreenY(sampleSpan(span, x).y, state.camera, m),
        });
      }
      pts.push({
        wx: x1,
        sx: worldToScreenX(x1, state.camera, m),
        sy: worldToScreenY(sampleSpan(span, x1).y, state.camera, m),
      });
      if (pts.length < 2) continue;

      let minSy = m.height;
      for (const pt of pts) if (pt.sy < minSy) minSy = pt.sy;
      const bg = ctx.createLinearGradient(0, minSy, 0, m.height + 20);
      bg.addColorStop(0, p.archFace);
      bg.addColorStop(0.28, p.terrainMain);
      bg.addColorStop(1, p.terrainDeep);

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(pts[0].sx, m.height + 32);
      for (const pt of pts) ctx.lineTo(pt.sx, pt.sy);
      ctx.lineTo(pts[pts.length - 1].sx, m.height + 32);
      ctx.closePath();
      ctx.fillStyle = bg;
      ctx.fill();

      // Clip interior decorations to the terrain body
      ctx.clip();

      // Carved stone cornice molding band following road curve
      ctx.beginPath();
      for (let k = 0; k < pts.length; k++) {
        if (k === 0) ctx.moveTo(pts[k].sx, pts[k].sy + 11);
        else ctx.lineTo(pts[k].sx, pts[k].sy + 11);
      }
      ctx.strokeStyle = p.archShade;
      ctx.lineWidth = 18;
      ctx.stroke();

      // Subtle weathered ashlar masonry block joints below cornice
      ctx.strokeStyle = 'rgba(8,10,18,0.22)';
      ctx.lineWidth = 1.4;
      for (let wx = Math.floor(x0 / 2.8) * 2.8; wx < x1 + 2.8; wx += 2.8) {
        const bx = worldToScreenX(wx, state.camera, m);
        const by = worldToScreenY(sampleSpan(span, Math.max(span.startX, Math.min(span.endX, wx))).y, state.camera, m);
        ctx.beginPath();
        ctx.moveTo(bx, by + 20);
        ctx.lineTo(bx, by + 54);
        ctx.moveTo(bx + m.ppm * 1.4, by + 54);
        ctx.lineTo(bx + m.ppm * 1.4, by + 94);
        ctx.moveTo(bx - 60, by + 54);
        ctx.lineTo(bx + 180, by + 54);
        ctx.stroke();
      }

      // Recessed dark semicircular aqueduct arches along the viaduct face!
      const archStep = 7.2;
      const archR = m.ppm * 2.0;
      ctx.fillStyle = p.terrainDeep;
      for (let ax = Math.ceil((span.startX + 4) / archStep) * archStep; ax <= span.endX - 4; ax += archStep) {
        if (ax < x0 - 4 || ax > x1 + 4) continue;
        const asx = worldToScreenX(ax, state.camera, m);
        const asy = worldToScreenY(sampleSpan(span, ax).y, state.camera, m) + m.ppm * 2.65;
        ctx.beginPath();
        ctx.arc(asx, asy, archR, Math.PI, 0, false);
        ctx.lineTo(asx + archR, m.height + 32);
        ctx.lineTo(asx - archR, m.height + 32);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = p.archTop;
        ctx.globalAlpha = 0.24;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(asx, asy, archR + 2, Math.PI, 0, false);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // World-specific cornice details: hanging emerald vines (Sanctum) or gold inlay seam (Observatory)
      if (p.id === 'sanctum') {
        ctx.strokeStyle = '#2F6E52';
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        for (let vx = Math.ceil(x0 / 3.8) * 3.8; vx <= x1 - 1; vx += 3.8) {
          const sx = worldToScreenX(vx, state.camera, m);
          const sy = worldToScreenY(sampleSpan(span, vx).y, state.camera, m) + 12;
          const vLen = 18 + ((Math.round(vx * 7) % 5) * 9);
          const sway = Math.sin(state.time * 2.4 + vx) * 4;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.quadraticCurveTo(sx + sway, sy + vLen * 0.5, sx + sway * 1.4, sy + vLen);
          ctx.stroke();
        }
      } else if (p.id === 'observatory') {
        ctx.beginPath();
        for (let k = 0; k < pts.length; k++) {
          if (k === 0) ctx.moveTo(pts[k].sx, pts[k].sy + 19);
          else ctx.lineTo(pts[k].sx, pts[k].sy + 19);
        }
        ctx.strokeStyle = 'rgba(202,166,94,0.55)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      ctx.restore();

      // Sunlit top road crest lip
      ctx.beginPath();
      for (let k = 0; k < pts.length; k++) {
        if (k === 0) ctx.moveTo(pts[k].sx, pts[k].sy);
        else ctx.lineTo(pts[k].sx, pts[k].sy);
      }
      ctx.strokeStyle = p.terrainCrest;
      ctx.lineWidth = Math.max(4, m.ppm * 0.16);
      ctx.lineCap = 'round';
      ctx.stroke();
    }
  }

  private drawStructure(ctx: CanvasRenderingContext2D, s: WorldStructure, state: RunState, p: WorldPalette, m: ViewportMetrics): void {
    const x0 = worldToScreenX(s.x, state.camera, m);
    const x1 = worldToScreenX(s.x + s.width, state.camera, m);
    const sw = x1 - x0;
    const baseY = worldToScreenY(s.y, state.camera, m);
    const topY = worldToScreenY(s.y + s.height, state.camera, m);
    const sh = baseY - topY;

    if (s.kind === 'platform') {
      const bays = Math.max(2, Math.round(s.width / 5.2));
      const bw = sw / bays;
      ctx.save();
      const bodyGrad = ctx.createLinearGradient(0, topY, 0, Math.max(baseY + 120, m.height));
      bodyGrad.addColorStop(0, p.archFace);
      bodyGrad.addColorStop(0.35, p.terrainMain);
      bodyGrad.addColorStop(1, p.terrainDeep);
      ctx.fillStyle = bodyGrad;
      ctx.fillRect(x0, topY, sw, m.height - topY + 24);

      // Carved stone cornice & connected temple meander
      ctx.fillStyle = p.archTop;
      ctx.fillRect(x0 - 4, topY - 2, sw + 8, Math.max(7, sh * 0.34));
      this.drawKeyFrieze(ctx, x0, x1, topY + 5, 13, p.archShade, p.archTop);

      // Deep shadowed semicircular arch bays with keystone voussoirs
      for (let b = 0; b < bays; b++) {
        const cx = x0 + b * bw + bw * 0.5;
        const r = bw * 0.34;
        ctx.fillStyle = p.terrainDeep;
        ctx.beginPath();
        ctx.arc(cx, baseY + r * 0.9, r, Math.PI, 0, false);
        ctx.lineTo(cx + r, m.height + 24);
        ctx.lineTo(cx - r, m.height + 24);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = p.archTop;
        ctx.globalAlpha = 0.28;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(cx, baseY + r * 0.9, r + 2, Math.PI, 0, false);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.restore();
      return;
    }

    if (s.kind === 'arch') {
      const clearance = s.clearance ?? 1.2;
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
      ctx.fillRect(x0 - 3, topY - 2, sw + 6, Math.max(5, (lintelBotY - topY) * 0.22));
      this.drawKeyFrieze(ctx, x0, x1, topY + 5, 12, p.archShade, p.archTop);
      ctx.restore();
      return;
    }

    if (s.kind === 'ribbon') {
      // Multi-layer crackling coral-gold energy grind rail + carved stone anchor pylons!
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
      // Stone anchor pylons
      ctx.fillStyle = p.archShade;
      const postW = Math.max(6, m.ppm * 0.34);
      ctx.fillRect(x0 - postW * 0.5, baseY, postW, m.height - baseY + 24);
      const endSy = worldToScreenY(endY, state.camera, m);
      ctx.fillRect(x1 - postW * 0.5, endSy, postW, m.height - endSy + 24);

      // Outer radiant aura
      ctx.lineCap = 'round';
      ctx.strokeStyle = p.scarfBase;
      ctx.globalAlpha = 0.28;
      ctx.lineWidth = Math.max(16, m.ppm * 0.72);
      traceCurve();
      ctx.stroke();

      // Primary glowing coral-gold plasma rail
      ctx.strokeStyle = p.accent;
      ctx.globalAlpha = 0.92;
      ctx.lineWidth = Math.max(6, m.ppm * 0.24);
      traceCurve();
      ctx.stroke();

      // Hot white-gold core streak
      ctx.strokeStyle = '#FFFCE6';
      ctx.globalAlpha = 1;
      ctx.lineWidth = Math.max(2.2, m.ppm * 0.08);
      traceCurve();
      ctx.stroke();

      // Travelling energy crackling sparks along rail
      ctx.strokeStyle = p.accentGlow;
      ctx.lineWidth = 1.6;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      for (let sp = 0; sp < 5; sp++) {
        const u = ((state.time * 0.65 + sp * 0.2) % 1);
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
      ctx.fillRect(x0 - 5, baseY - 4, sw + 10, m.height - baseY + 28);
      ctx.fillStyle = p.terrainMain;
      ctx.fillRect(x0, topY, sw, sh + 4);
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
      // Multi-faceted weathered stone boulder with internal glowing cracks!
      const cx = (x0 + x1) * 0.5;
      const rad = Math.max(10, sw * 0.52);
      ctx.save();
      ctx.translate(cx, baseY - rad * 0.94);
      ctx.rotate(s.rot ?? 0);

      const verts: Array<[number, number]> = [];
      const sides = 7;
      for (let k = 0; k < sides; k++) {
        const a = (k / sides) * Math.PI * 2;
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

      // Facet shadow planes
      ctx.fillStyle = 'rgba(10,8,16,0.34)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(verts[1][0], verts[1][1]);
      ctx.lineTo(verts[2][0], verts[2][1]);
      ctx.lineTo(verts[3][0], verts[3][1]);
      ctx.closePath();
      ctx.fill();

      // Glowing magma / rune fissures inside rock
      ctx.strokeStyle = p.hazardGlow;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(-rad * 0.45, -rad * 0.15);
      ctx.lineTo(-rad * 0.05, rad * 0.08);
      ctx.lineTo(rad * 0.38, -rad * 0.28);
      ctx.moveTo(-rad * 0.05, rad * 0.08);
      ctx.lineTo(rad * 0.20, rad * 0.46);
      ctx.stroke();

      // Sunlit crest rim
      ctx.strokeStyle = p.archTop;
      ctx.globalAlpha = 0.52;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(verts[4][0], verts[4][1]);
      ctx.lineTo(verts[5][0], verts[5][1]);
      ctx.lineTo(verts[6][0], verts[6][1]);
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
      ctx.moveTo(x0, baseY + 6);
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

      ctx.save();
      ctx.translate(sx, sy);

      if (e.kind === 'drone') {
        const cy = -u * 0.75;
        ctx.translate(0, cy);
        const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, u * 1.15);
        halo.addColorStop(0, `${p.hazardGlow}99`);
        halo.addColorStop(1, `${p.hazardGlow}00`);
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, 0, u * 1.15, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = p.archTop;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, u * 0.48, 0, Math.PI * 2);
        ctx.stroke();

        ctx.rotate(state.time * (2.5 + e.telegraphTimer * 4));
        ctx.fillStyle = p.heroBody;
        for (let k = 0; k < 6; k++) {
          ctx.save();
          ctx.rotate((k / 6) * Math.PI * 2);
          ctx.beginPath();
          ctx.moveTo(-u * 0.16, -u * 0.46);
          ctx.lineTo(0, -u * 0.96);
          ctx.lineTo(u * 0.18, -u * 0.48);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = p.archTop;
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.restore();
        }
        ctx.fillStyle = e.telegraphTimer > 0.3 ? '#FFFFFF' : p.hazardGlow;
        ctx.beginPath();
        ctx.moveTo(0, -u * 0.28);
        ctx.lineTo(u * 0.24, 0);
        ctx.lineTo(0, u * 0.28);
        ctx.lineTo(-u * 0.24, 0);
        ctx.closePath();
        ctx.fill();
      } else if (e.kind === 'scarab') {
        // 6 articulated 2-segment bent armored legs
        ctx.strokeStyle = p.heroBody;
        ctx.lineWidth = Math.max(2.6, u * 0.085);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let k = -1; k <= 1; k++) {
          const swing = Math.sin(state.time * 14 + k * 2) * u * 0.16;
          const hipX = k * u * 0.40;
          const kneeX = hipX + k * u * 0.24 + swing * 0.5;
          const kneeY = -u * 0.62;
          const footX = kneeX + k * u * 0.14 + swing;
          ctx.beginPath();
          ctx.moveTo(hipX, -u * 0.44);
          ctx.lineTo(kneeX, kneeY);
          ctx.lineTo(footX, -u * 0.02);
          ctx.stroke();
        }

        // Faceted angular armored carapace (NO flat oval!)
        const cg = ctx.createLinearGradient(0, -u * 1.15, 0, -u * 0.25);
        cg.addColorStop(0, p.archFace);
        cg.addColorStop(0.55, p.heroBody);
        cg.addColorStop(1, p.terrainDeep);
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.moveTo(-u * 0.90, -u * 0.52);
        ctx.lineTo(-u * 0.62, -u * 0.96);
        ctx.lineTo(-u * 0.08, -u * 1.12);
        ctx.lineTo(u * 0.56, -u * 0.94);
        ctx.lineTo(u * 0.88, -u * 0.54);
        ctx.lineTo(u * 0.64, -u * 0.28);
        ctx.lineTo(-u * 0.66, -u * 0.28);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = p.archTop;
        ctx.lineWidth = 1.8;
        ctx.stroke();

        // Segmented dorsal gold ridge seams
        ctx.beginPath();
        ctx.moveTo(-u * 0.34, -u * 1.04);
        ctx.lineTo(-u * 0.20, -u * 0.34);
        ctx.moveTo(u * 0.16, -u * 1.05);
        ctx.lineTo(u * 0.26, -u * 0.34);
        ctx.stroke();

        // Curved front mandibles
        ctx.strokeStyle = p.archTop;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(-u * 0.82, -u * 0.44);
        ctx.quadraticCurveTo(-u * 1.12, -u * 0.40, -u * 1.16, -u * 0.22);
        ctx.stroke();

        // Glowing underbelly furnace & visor eye slit
        ctx.fillStyle = p.hazardGlow;
        ctx.fillRect(-u * 0.35, -u * 0.40, u * 0.65, u * 0.12);
        ctx.fillRect(-u * 0.78, -u * 0.68, u * 0.26, u * 0.10);
      } else {
        // Winged Sanctum / Astral Guardian Golem
        const cy = -u * 1.32;
        ctx.translate(0, cy);
        if (state.worldId === 'sanctum') {
          const flap = Math.sin(state.time * 3.8 + e.phase) * 0.10;
          for (const side of [-1, 1]) {
            ctx.save();
            ctx.scale(side, 1);
            ctx.rotate(-0.28 + flap);
            // 5 sculpted stone-and-gold pinion feathers!
            for (let f = 0; f < 5; f++) {
              ctx.save();
              ctx.rotate(-0.18 + f * 0.22);
              const fLen = u * (1.85 - f * 0.22);
              ctx.fillStyle = f % 2 === 0 ? p.archTop : p.archFace;
              ctx.strokeStyle = p.terrainDeep;
              ctx.lineWidth = 1.6;
              ctx.beginPath();
              ctx.moveTo(u * 0.32, -u * 0.08);
              ctx.lineTo(u * 0.32 + fLen, -u * 0.28);
              ctx.lineTo(u * 0.32 + fLen * 0.88, u * 0.10);
              ctx.lineTo(u * 0.32, u * 0.14);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
              ctx.restore();
            }
            // Gold circular wing medallion
            ctx.strokeStyle = p.accentGlow;
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.arc(u * 0.66, -u * 0.22, u * 0.16, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
        }
        // Pelvis crystal shard
        ctx.fillStyle = p.heroBody;
        ctx.beginPath();
        ctx.moveTo(-u * 0.26, u * 0.56);
        ctx.lineTo(u * 0.26, u * 0.56);
        ctx.lineTo(0, u * 1.15);
        ctx.closePath();
        ctx.fill();

        // Sculpted chevron chest armor
        ctx.fillStyle = p.heroBody;
        ctx.beginPath();
        ctx.moveTo(0, -u * 0.86);
        ctx.lineTo(u * 0.72, -u * 0.18);
        ctx.lineTo(u * 0.42, u * 0.62);
        ctx.lineTo(-u * 0.42, u * 0.62);
        ctx.lineTo(-u * 0.72, -u * 0.18);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = p.archTop;
        ctx.lineWidth = 2;
        ctx.stroke();

        // Detached armored gauntlets
        const thrust = e.telegraphTimer * u * 0.38;
        for (const ox of [-u * 0.92 - thrust, u * 0.92]) {
          ctx.fillStyle = p.heroBody;
          ctx.fillRect(ox - u * 0.16, -u * 0.12, u * 0.32, u * 0.36);
          ctx.strokeStyle = p.archTop;
          ctx.lineWidth = 1.6;
          ctx.strokeRect(ox - u * 0.16, -u * 0.12, u * 0.32, u * 0.36);
        }

        // Glowing heart core
        ctx.fillStyle = e.telegraphTimer > 0.35 ? '#FFFFFF' : p.hazardGlow;
        ctx.beginPath();
        ctx.moveTo(0, -u * 0.28);
        ctx.lineTo(u * 0.26, 0);
        ctx.lineTo(0, u * 0.28);
        ctx.lineTo(-u * 0.26, 0);
        ctx.closePath();
        ctx.fill();

        // Floating horned diamond helm
        ctx.fillStyle = p.heroBody;
        ctx.beginPath();
        ctx.moveTo(0, -u * 1.68);
        ctx.lineTo(u * 0.38, -u * 1.24);
        ctx.lineTo(0, -u * 0.90);
        ctx.lineTo(-u * 0.38, -u * 1.24);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = p.archTop;
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.fillStyle = p.hazardGlow;
        ctx.fillRect(-u * 0.22, -u * 1.28, u * 0.26, u * 0.10);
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
        ctx.lineWidth = Math.max(5, u * 0.24 * k);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, s.radius * u * 0.65, -Math.PI * 0.45, Math.PI * 0.45);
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
    }
    ctx.restore();
  }

  private drawGhostCompanion(ctx: CanvasRenderingContext2D, state: RunState, p: WorldPalette, m: ViewportMetrics): void {
    const g = sampleGhostAt(state.ghostPlayback, state.time);
    if (!g) return;
    const sx = worldToScreenX(g.x, state.camera, m);
    const sy = worldToScreenY(g.y, state.camera, m);
    ctx.save();
    ctx.globalAlpha = 0.32;
    ctx.fillStyle = p.accentGlow;
    ctx.fillRect(sx - m.ppm * 0.2, sy - m.ppm * 1.4, m.ppm * 0.4, m.ppm * 1.3);
    ctx.restore();
  }

  private drawAfterimages(ctx: CanvasRenderingContext2D, state: RunState, p: WorldPalette, m: ViewportMetrics): void {
    const u = m.ppm;
    ctx.save();
    for (const a of state.afterimages) {
      if (!a.active || a.life <= 0) continue;
      ctx.globalAlpha = (a.life / a.maxLife) * 0.32;
      ctx.fillStyle = p.accent;
      const sx = worldToScreenX(a.x, state.camera, m);
      const sy = worldToScreenY(a.y, state.camera, m);
      ctx.beginPath();
      ctx.ellipse(sx, sy - u * 0.85, u * 0.28, u * 0.72, -a.leanAngle, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** Renders twin silky flowing scarf tails as smooth quadratic-midpoint filled ribbon polygons! */
  private drawScarf(ctx: CanvasRenderingContext2D, state: RunState, p: WorldPalette, m: ViewportMetrics): void {
    const scarf = state.scarf;
    if (scarf.length < 3) return;

    const drawRibbon = (color: string, widthScale: number, phase: number, alpha: number, yShift: number): void => {
      const n = scarf.length;
      const pts: Array<{ x: number; y: number }> = [];
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        const wOff = Math.sin(state.time * 9.5 - i * 0.58 + phase) * 0.14 * t;
        pts.push({
          x: worldToScreenX(scarf[i].x, state.camera, m),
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
        const halfW = Math.max(1.2, m.ppm * 0.17 * widthScale * (1 - t * 0.85));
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

    drawRibbon(lerpHex(p.scarfFlow, p.accentGlow, state.overdrive ? 0.9 : state.flow * 0.45), 0.72, 1.4, 0.92, 0.08);
    drawRibbon(p.scarfBase, 1.0, 0, 0.98, 0.18);
  }

  /** Sculpted illustrated hooded warrior with armored legs/boots, chest plate, split cape & curved scimitar polygon! */
  private drawHero(ctx: CanvasRenderingContext2D, state: RunState, p: WorldPalette, m: ViewportMetrics): void {
    const r = state.runner;
    const sx = worldToScreenX(r.x, state.camera, m);
    const sy = worldToScreenY(r.y, state.camera, m);
    const u = m.ppm * 1.12;

    ctx.save();
    ctx.translate(sx, sy);
    if (r.spinAngle > 0.01) {
      ctx.translate(0, -u * 0.9);
      ctx.rotate(-r.spinAngle);
      ctx.translate(0, u * 0.9);
    }
    ctx.rotate(-r.leanAngle);
    ctx.scale(r.squashX, r.squashY);

    if (r.invulnTimer > 0) {
      ctx.strokeStyle = p.accentGlow;
      ctx.lineWidth = 2.4;
      ctx.globalAlpha = Math.min(0.62, r.invulnTimer * 0.62);
      ctx.beginPath();
      ctx.arc(0, -u * 0.95, u * 1.15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Tapered Armored Legs + Greaves + Boots
    const drawLeg = (legIdx: number): void => {
      const ph = r.grounded ? r.runPhase + legIdx * Math.PI : legIdx === 0 ? 0.65 : 3.5;
      const th = r.sliding ? (legIdx === 0 ? 1.25 : 0.45) : Math.sin(ph) * 0.78;
      const kb = r.sliding ? (legIdx === 0 ? 0.25 : 1.35) : Math.max(0.15, -Math.cos(ph) * 0.95 + 0.3);
      const hy = -u * 0.85;
      const kx = Math.sin(th) * u * 0.44;
      const ky = hy + Math.cos(th) * u * 0.44;
      const fx = kx + Math.sin(th - kb) * u * 0.42;
      const fy = Math.min(-u * 0.02, ky + Math.cos(th - kb) * u * 0.42);

      // Thigh polygon
      ctx.strokeStyle = legIdx === 0 ? p.heroBody : p.terrainDeep;
      ctx.lineWidth = Math.max(4, u * 0.17);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, hy);
      ctx.lineTo(kx, ky);
      ctx.stroke();

      // Armored greave calf + metallic highlight
      ctx.strokeStyle = legIdx === 0 ? p.archTop : p.archFace;
      ctx.lineWidth = Math.max(3, u * 0.12);
      ctx.beginPath();
      ctx.moveTo(kx, ky);
      ctx.lineTo(fx, fy);
      ctx.stroke();

      // Boot
      ctx.fillStyle = p.heroBody;
      ctx.fillRect(fx - u * 0.06, fy - u * 0.05, u * 0.22, u * 0.09);
    };
    drawLeg(1); // Back leg

    // Billowing Split Cloak Coattails behind waist
    const torsoY = r.sliding ? -u * 0.62 : -u * 1.18;
    const flutter = Math.sin(state.time * 12) * u * 0.08;
    ctx.fillStyle = p.heroBody;
    ctx.beginPath();
    ctx.moveTo(-u * 0.18, torsoY + u * 0.28);
    ctx.quadraticCurveTo(-u * 0.56, torsoY + u * 0.56 + flutter, -u * 0.78, torsoY + u * 0.78 + flutter);
    ctx.lineTo(-u * 0.34, torsoY + u * 0.68);
    ctx.closePath();
    ctx.fill();

    drawLeg(0); // Front leg

    // Sculpted Armored Warrior Torso + Chest Cuirass + Glowing Diamond Core
    ctx.fillStyle = p.heroBody;
    ctx.beginPath();
    ctx.moveTo(-u * 0.24, torsoY + u * 0.42);
    ctx.lineTo(-u * 0.22, torsoY - u * 0.22);
    ctx.lineTo(u * 0.22, torsoY - u * 0.22);
    ctx.lineTo(u * 0.26, torsoY + u * 0.42);
    ctx.closePath();
    ctx.fill();

    const armorPlateColor = p.id === 'dunes' ? '#3B312B' : p.id === 'sanctum' ? '#2B3E52' : '#243047';
    ctx.fillStyle = armorPlateColor;
    ctx.beginPath();
    ctx.moveTo(-u * 0.06, torsoY - u * 0.20);
    ctx.lineTo(u * 0.22, torsoY - u * 0.18);
    ctx.lineTo(u * 0.24, torsoY + u * 0.12);
    ctx.lineTo(u * 0.02, torsoY + u * 0.20);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = p.accent;
    ctx.lineWidth = Math.max(1.2, u * 0.032);
    ctx.stroke();

    // Shoulder Pauldron & Belt Accent
    ctx.fillStyle = armorPlateColor;
    ctx.beginPath();
    ctx.ellipse(u * 0.04, torsoY - u * 0.16, u * 0.16, u * 0.10, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#D9AA4E';
    ctx.lineWidth = Math.max(1.2, u * 0.035);
    ctx.stroke();

    ctx.fillStyle = '#D9AA4E';
    ctx.fillRect(-u * 0.22, torsoY + u * 0.26, u * 0.46, Math.max(2, u * 0.07));

    // Glowing chest core
    ctx.fillStyle = p.accentGlow;
    ctx.beginPath();
    ctx.arc(u * 0.14, torsoY - u * 0.01, Math.max(2, u * 0.05), 0, Math.PI * 2);
    ctx.fill();

    // Weapon arm gripping tapered curved Sunblade scimitar polygon with golden gradient body
    ctx.save();
    ctx.translate(u * 0.16, torsoY + u * 0.04);
    ctx.rotate(r.slashTimer > 0 ? 0.55 - (r.slashTimer / 0.26) * 1.8 : -0.18);
    // Subtle blade aura
    ctx.fillStyle = `${p.accent}44`;
    ctx.beginPath();
    ctx.moveTo(0, -u * 0.07);
    ctx.quadraticCurveTo(u * 0.62, u * 0.14, u * 1.36, -u * 0.34);
    ctx.quadraticCurveTo(u * 0.65, -u * 0.03, 0, u * 0.09);
    ctx.closePath();
    ctx.fill();
    // Golden-amber blade body
    const bladeGrad = ctx.createLinearGradient(0, 0, u * 1.28, -u * 0.28);
    bladeGrad.addColorStop(0, p.accent);
    bladeGrad.addColorStop(0.55, '#FFD978');
    bladeGrad.addColorStop(1, '#FFFCE6');
    ctx.fillStyle = bladeGrad;
    ctx.beginPath();
    ctx.moveTo(0, -u * 0.028);
    ctx.quadraticCurveTo(u * 0.62, u * 0.11, u * 1.32, -u * 0.30);
    ctx.quadraticCurveTo(u * 0.68, -u * 0.04, 0, u * 0.052);
    ctx.closePath();
    ctx.fill();
    // Bright white cutting edge
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(1.2, u * 0.028);
    ctx.beginPath();
    ctx.moveTo(u * 0.06, -u * 0.015);
    ctx.quadraticCurveTo(u * 0.64, u * 0.095, u * 1.32, -u * 0.30);
    ctx.stroke();
    // Crossguard
    ctx.fillStyle = '#D9AA4E';
    ctx.fillRect(-u * 0.04, -u * 0.10, u * 0.07, u * 0.20);
    ctx.restore();

    // Sharp Wind-Swept Hood + Glowing Visor Eye
    const headY = torsoY - u * 0.38;
    ctx.fillStyle = p.heroBody;
    ctx.beginPath();
    ctx.arc(u * 0.04, headY, u * 0.23, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-u * 0.04, headY - u * 0.22);
    ctx.lineTo(-u * 0.42, headY - u * 0.05);
    ctx.lineTo(u * 0.04, headY + u * 0.18);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = p.accentGlow;
    ctx.beginPath();
    ctx.ellipse(u * 0.17, headY - u * 0.02, Math.max(2.4, u * 0.065), Math.max(1.6, u * 0.038), -0.15, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D, state: RunState, p: WorldPalette, m: ViewportMetrics): void {
    ctx.save();
    for (let i = 0; i < state.particles.length; i++) {
      const pt = state.particles[i];
      if (!pt.active) continue;
      const t = pt.life / pt.maxLife;
      const sx = worldToScreenX(pt.x, state.camera, m);
      const sy = worldToScreenY(pt.y, state.camera, m);
      ctx.globalAlpha = t * (pt.kind === 'dust' ? 0.50 : 0.88);
      if (pt.kind === 'wind') {
        // Tiny crisp drifting leaf flecks / subtle dust motes
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(state.time * 2.5 + i);
        ctx.fillStyle = p.id === 'sanctum' ? '#7AA86E' : pt.color;
        ctx.globalAlpha = t * 0.48;
        const rx = Math.min(5.5, Math.max(2.0, pt.size * m.ppm * 0.14));
        const ry = rx * 0.43;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (pt.kind === 'ring') {
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = Math.max(1.8, t * 3.8);
        ctx.beginPath();
        ctx.arc(sx, sy, (pt.size + (1 - t) * 2.6) * m.ppm, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = pt.color;
        const r = Math.max(1.6, pt.size * m.ppm * (0.4 + 0.6 * t));
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawForegroundFoliage(ctx: CanvasRenderingContext2D, w: number, h: number, p: WorldPalette): void {
    ctx.save();
    ctx.fillStyle = p.terrainDeep;
    ctx.globalAlpha = 0.94;
    for (const side of [0, 1]) {
      const bx = side === 0 ? 0 : w;
      const dir = side === 0 ? 1 : -1;
      for (let k = 0; k < 5; k++) {
        ctx.beginPath();
        ctx.moveTo(bx, h + 16);
        ctx.quadraticCurveTo(bx + dir * (38 + k * 28), h - (74 + k * 20), bx + dir * (92 + k * 34), h - (14 + k * 26));
        ctx.quadraticCurveTo(bx + dir * (36 + k * 14), h - 20, bx, h + 16);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}
