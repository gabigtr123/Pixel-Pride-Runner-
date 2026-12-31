import type { RunState, ScenicLandmark, WorldStructure } from '../core/types.ts';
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

    const shakeX = cam.shake > 0 ? Math.sin(state.time * 58) * cam.shake * 7 : 0;
    const shakeY = cam.shake > 0 ? Math.cos(state.time * 67) * cam.shake * 5 : 0;
    ctx.translate(w * 0.5 + shakeX, h * 0.5 + shakeY);
    if (Math.abs(cam.roll) > 0.0004) {
      ctx.rotate(cam.roll);
    }
    ctx.translate(-w * 0.5, -h * 0.5);

    const metrics = getViewportMetrics(cam, w, h);

    // 1. Sky Gradient, Stars, Shooting Stars, Ringed Planet, Aurora, Volumetric Sunbeams & Painterly Clouds
    this.drawSky(ctx, w, h, state, palette);

    // 2. Deep Horizon Ridges, Temple Domes, Waterfalls & Origami Birds
    this.drawParallaxMountains(ctx, w, h, state, 0.04, 0.50, 92, palette.farLayer, 0.72);
    this.drawParallaxMountains(ctx, w, h, state, 0.09, 0.58, 72, palette.farLayer, 0.94);
    this.drawLandmarks(ctx, state, palette, metrics, 'far');
    this.drawHorizonMist(ctx, w, h, palette, 0.34, 0.38);
    this.drawParallaxMountains(ctx, w, h, state, 0.17, 0.67, 54, palette.midLayer, 1.0);
    this.drawLandmarks(ctx, state, palette, metrics, 'mid');
    this.drawBirds(ctx, state, palette, metrics);
    this.drawMirrorSea(ctx, w, h, state, palette, metrics);
    this.drawHorizonMist(ctx, w, h, palette, 0.56, 0.18);

    // 3. Back-layer Architecture & Wonders
    if (state.mode === 'stage' && state.stageLength > 0) {
      this.drawSanctumGate(ctx, state, palette, metrics);
    }
    for (let i = 0; i < state.structures.length; i++) {
      const s = state.structures[i];
      if (s.shattered) continue;
      if (s.x + s.width < metrics.worldLeft - 6 || s.x > metrics.worldRight + 6) continue;
      if (
        s.kind === 'platform' ||
        s.kind === 'arch' ||
        s.kind === 'monolith' ||
        s.kind === 'ribbon' ||
        s.kind === 'updraft' ||
        s.kind === 'bridge' ||
        s.kind === 'banner'
      ) {
        this.drawStructure(ctx, s, state, palette, metrics);
      }
    }

    // 4. Sculpted Foreground Terrain Spans with Cliff Strata, Reeds & Embedded Temple Lanterns
    this.drawTerrain(ctx, state, palette, metrics);

    // 5. Foreground Interactive Structures (Gates, Rings, Bounce Pads, Barriers, Hazards, Rolling Boulders)
    for (let i = 0; i < state.structures.length; i++) {
      const s = state.structures[i];
      if (s.shattered) continue;
      if (s.x + s.width < metrics.worldLeft - 4 || s.x > metrics.worldRight + 4) continue;
      if (
        s.kind === 'gate' ||
        s.kind === 'barrier' ||
        s.kind === 'hazard' ||
        s.kind === 'bounce' ||
        s.kind === 'ring' ||
        s.kind === 'boulder'
      ) {
        this.drawStructure(ctx, s, state, palette, metrics);
      }
    }

    // 6. Faceted Light Shards
    this.drawShards(ctx, state, palette, metrics);

    // 7. Luminous Ghost Companion & Hero Afterimage Silhouettes
    this.drawGhostCompanion(ctx, state, palette, metrics);
    this.drawAfterimages(ctx, state, palette, metrics);

    // 8. Hero Aura Glow, Flowing Verlet Scarf, Aegis Flow Shield & Articulated Traveler
    this.drawHeroAura(ctx, state, palette, metrics);
    this.drawScarf(ctx, state, palette, metrics);
    this.drawHero(ctx, state, palette, metrics);

    // 9. Ambient Dust, Sparks, Petals, Embers & Wind Filaments
    this.drawParticles(ctx, state, metrics);

    // 10. Foreground Parallax Silhouette Framing (1.35x speed!)
    this.drawLandmarks(ctx, state, palette, metrics, 'fore');

    // 11. Subtle Radial Speed-Lines at High Velocity / Overdrive / Dash
    this.drawSpeedLines(ctx, w, h, state, palette);

    // 12. Subtle Gallery Vignette & Luminous Pulse
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, h * 0.35, w * 0.5, h * 0.5, w * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(8,6,18,0.28)');
    ctx.fillStyle = vig;
    ctx.fillRect(-32, -32, w + 64, h + 64);

    if (state.lightPulse > 0.01) {
      ctx.fillStyle = palette.accentGlow;
      ctx.globalAlpha = state.lightPulse * 0.16;
      ctx.fillRect(-32, -32, w + 64, h + 64);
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

    if (p.starAlpha > 0.02) {
      ctx.save();
      for (let i = 0; i < 52; i++) {
        const sx = (((i * 197.3) % 1000) / 1000) * w;
        const sy = (((i * 89.7) % 1000) / 1000) * h * 0.56;
        const twinkle = 0.55 + 0.45 * Math.sin(state.time * (1.3 + (i % 5) * 0.35) + i * 1.9);
        const r = i % 7 === 0 ? 1.9 : 1.15;
        ctx.fillStyle = '#FFFDF5';
        ctx.globalAlpha = p.starAlpha * twinkle * 0.85;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      // Shooting Stars streaking quietly across the twilight sky
      for (let i = 0; i < state.shootingStars.length; i++) {
        const st = state.shootingStars[i];
        if (!st.active) continue;
        const t = st.life / st.maxLife;
        const sx = st.x * w;
        const sy = st.y * h;
        const tailX = sx - st.vx * w * 0.14;
        const tailY = sy - st.vy * h * 0.14;
        const sGrad = ctx.createLinearGradient(sx, sy, tailX, tailY);
        sGrad.addColorStop(0, '#FFFFFF');
        sGrad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.strokeStyle = sGrad;
        ctx.globalAlpha = t * p.starAlpha * 0.9;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(tailX, tailY);
        ctx.stroke();
      }

      if (p.starAlpha > 0.45) {
        // Colossal mythic ringed planet in Twilight Observatory
        const px = w * 0.28;
        const py = h * 0.26;
        const pr = Math.min(w, h) * 0.088;
        ctx.save();
        ctx.globalAlpha = p.starAlpha * 0.85;
        // Back half of planetary ring
        ctx.strokeStyle = p.accentGlow;
        ctx.lineWidth = Math.max(4, pr * 0.14);
        ctx.globalAlpha = p.starAlpha * 0.28;
        ctx.beginPath();
        ctx.ellipse(px, py, pr * 2.15, pr * 0.46, -0.26, Math.PI, Math.PI * 2);
        ctx.stroke();

        // Planet body shaded by twilight crescent light
        const pGrad = ctx.createRadialGradient(
          px + pr * 0.45,
          py - pr * 0.35,
          pr * 0.15,
          px,
          py,
          pr * 1.15
        );
        pGrad.addColorStop(0, p.celestialGlow);
        pGrad.addColorStop(0.42, p.skyMid);
        pGrad.addColorStop(1, p.skyTop);
        ctx.globalAlpha = p.starAlpha * 0.88;
        ctx.fillStyle = pGrad;
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();

        // Front half of planetary ring
        ctx.strokeStyle = p.celestialGlow;
        ctx.lineWidth = Math.max(5, pr * 0.16);
        ctx.globalAlpha = p.starAlpha * 0.56;
        ctx.beginPath();
        ctx.ellipse(px, py, pr * 2.15, pr * 0.46, -0.26, 0, Math.PI);
        ctx.stroke();
        ctx.restore();

        const auroraY = h * 0.22;
        const aGrad = ctx.createLinearGradient(0, auroraY - 80, 0, auroraY + 120);
        aGrad.addColorStop(0, 'rgba(127, 234, 224, 0)');
        aGrad.addColorStop(0.42, 'rgba(127, 234, 224, 0.22)');
        aGrad.addColorStop(0.75, 'rgba(196, 140, 248, 0.12)');
        aGrad.addColorStop(1, 'rgba(127, 234, 224, 0)');
        ctx.fillStyle = aGrad;
        ctx.globalAlpha = p.starAlpha;
        ctx.beginPath();
        ctx.moveTo(0, auroraY + 120);
        for (let x = 0; x <= w; x += 36) {
          const wave =
            Math.sin(x * 0.004 + state.time * 0.35) * 26 +
            Math.cos(x * 0.009 - state.time * 0.22) * 12;
          ctx.lineTo(x, auroraY - 40 + wave);
        }
        ctx.lineTo(w, auroraY + 120);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    const sunX = w * 0.74;
    const sunY = h * 0.25;
    const sunR = Math.min(w, h) * 0.068;

    // Volumetric diagonal sunbeams
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const drift = Math.sin(state.time * 0.24 + i * 1.9) * 34;
      const beamW = w * (0.08 + i * 0.032);
      const bx0 = sunX - 20 - i * 110 + drift;
      const bx1 = bx0 - h * 0.65;
      const bGrad = ctx.createLinearGradient(sunX, sunY, bx1, h * 0.92);
      bGrad.addColorStop(0, `${p.celestialGlow}32`);
      bGrad.addColorStop(0.55, `${p.celestialGlow}14`);
      bGrad.addColorStop(1, `${p.celestialGlow}00`);
      ctx.fillStyle = bGrad;
      ctx.beginPath();
      ctx.moveTo(bx0, 0);
      ctx.lineTo(bx0 + beamW, 0);
      ctx.lineTo(bx1 + beamW * 1.48, h);
      ctx.lineTo(bx1, h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    const halo = ctx.createRadialGradient(sunX, sunY, sunR * 0.65, sunX, sunY, sunR * 4.2);
    halo.addColorStop(0, p.celestialGlow);
    halo.addColorStop(0.32, `${p.celestialGlow}55`);
    halo.addColorStop(1, `${p.celestialGlow}00`);
    ctx.save();
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR * 4.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = p.celestial;
    ctx.globalAlpha = 0.18;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR * 1.68, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 0.09;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR * 2.35, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = 0.98;
    ctx.fillStyle = p.celestial;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Painterly backlit cumulus cloud banks with warm silver-lining rims
    ctx.save();
    for (let i = 0; i < 6; i++) {
      const spanW = w * (0.20 + (i % 3) * 0.08);
      const speed = 5 + i * 2.4;
      const cx =
        ((w + spanW * 2) - ((state.time * speed + i * 290 + state.camera.x * 1.8) % (w + spanW * 2))) -
        spanW;
      const cy = h * (0.14 + (i % 4) * 0.075);
      const ch = 16 + (i % 3) * 11;

      const cGrad = ctx.createLinearGradient(cx, cy - ch, cx, cy + ch * 0.7);
      cGrad.addColorStop(0, p.celestialGlow);
      cGrad.addColorStop(0.38, p.skyHorizon);
      cGrad.addColorStop(1, p.skyMid);
      ctx.fillStyle = cGrad;
      ctx.globalAlpha = p.starAlpha > 0.45 ? 0.14 : 0.28;

      ctx.beginPath();
      ctx.ellipse(cx + spanW * 0.5, cy, spanW * 0.5, ch * 0.55, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + spanW * 0.3, cy - ch * 0.22, spanW * 0.26, ch * 0.62, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + spanW * 0.66, cy - ch * 0.18, spanW * 0.28, ch * 0.58, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawMirrorSea(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    state: RunState,
    p: WorldPalette,
    m: ViewportMetrics
  ): void {
    const seaWorldY = state.camera.y - 6.6;
    const seaY = worldToScreenY(seaWorldY, state.camera, m);
    if (seaY >= h + 20) return;

    ctx.save();
    const grad = ctx.createLinearGradient(0, seaY, 0, h);
    grad.addColorStop(0, p.skyHorizon);
    grad.addColorStop(0.35, p.skyMid);
    grad.addColorStop(1, p.skyTop);
    ctx.globalAlpha = 0.72;
    ctx.fillStyle = grad;
    ctx.fillRect(-16, seaY, w + 32, h - seaY + 20);

    // Sun/Moon water reflection shimmer ticks
    const sunX = w * 0.74;
    ctx.fillStyle = p.celestialGlow;
    for (let k = 0; k < 10; k++) {
      const ry = seaY + 6 + k * 14;
      if (ry > h) break;
      const rw = (88 - k * 5) + Math.sin(state.time * 3.5 + k * 1.7) * 16;
      const rx = sunX + Math.cos(state.time * 2.1 + k) * 12;
      ctx.globalAlpha = 0.42 - k * 0.032;
      ctx.beginPath();
      ctx.roundRect(rx - rw * 0.5, ry, rw, 3.2, 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawParallaxMountains(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    state: RunState,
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

  private drawBirds(
    ctx: CanvasRenderingContext2D,
    state: RunState,
    p: WorldPalette,
    m: ViewportMetrics
  ): void {
    ctx.save();
    ctx.strokeStyle = p.heroBody;
    ctx.globalAlpha = 0.48;
    ctx.lineCap = 'round';
    for (let i = 0; i < state.birds.length; i++) {
      const b = state.birds[i];
      if (!b.active) continue;
      const sx = worldToScreenX(b.x, state.camera, m);
      const sy = worldToScreenY(b.y, state.camera, m);
      if (sx < -40 || sx > m.width + 40) continue;
      const span = b.scale * m.ppm * 1.15;
      const flap = Math.sin(b.wingPhase) * span * 0.42;
      ctx.lineWidth = Math.max(1.2, span * 0.14);
      ctx.beginPath();
      ctx.moveTo(sx - span, sy - flap);
      ctx.quadraticCurveTo(sx - span * 0.4, sy - span * 0.25, sx, sy);
      ctx.quadraticCurveTo(sx + span * 0.4, sy - span * 0.25, sx + span, sy - flap);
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
    const parallax = layer === 'far' ? 0.24 : layer === 'mid' ? 0.45 : 1.32;
    const fill = layer === 'far' ? p.farLayer : layer === 'mid' ? p.midLayer : p.terrainDeep;
    const baseScreenY = m.height * (layer === 'far' ? 0.60 : layer === 'mid' ? 0.72 : 0.96);

    ctx.save();
    ctx.fillStyle = fill;
    ctx.strokeStyle = p.skyHorizon;
    ctx.globalAlpha = layer === 'far' ? 0.75 : layer === 'mid' ? 0.90 : 0.85;

    for (let i = 0; i < state.landmarks.length; i++) {
      const lm = state.landmarks[i];
      if (lm.layer !== layer) continue;
      const sx =
        layer === 'fore'
          ? m.width * 0.5 + (lm.x - state.camera.x * parallax) * m.ppm
          : m.width * 0.5 +
            (lm.x - state.camera.x * parallax) * (m.ppm * (layer === 'far' ? 0.42 : 0.62));
      if (sx < -260 || sx > m.width + 260) continue;
      const sy = baseScreenY - (lm.y - state.camera.y * 0.15) * (m.ppm * 0.2);
      const u = m.ppm * lm.scale * (layer === 'far' ? 0.62 : layer === 'mid' ? 0.88 : 1.15);

      if (layer === 'fore') {
        ctx.beginPath();
        ctx.moveTo(sx - u * 0.32, m.height + 24);
        ctx.lineTo(sx - u * 0.22, m.height - u * 4.2);
        ctx.lineTo(sx, m.height - u * 4.8);
        ctx.lineTo(sx + u * 0.22, m.height - u * 4.2);
        ctx.lineTo(sx + u * 0.32, m.height + 24);
        ctx.closePath();
        ctx.fill();
        continue;
      }

      if (lm.kind === 'templeDome') {
        ctx.fillRect(sx - u * 1.4, sy - u * 1.8, u * 2.8, u * 5.6);
        ctx.beginPath();
        ctx.arc(sx, sy - u * 1.8, u * 1.15, Math.PI, 0);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(sx - u * 0.12, sy - u * 2.9);
        ctx.lineTo(sx, sy - u * 3.7);
        ctx.lineTo(sx + u * 0.12, sy - u * 2.9);
        ctx.closePath();
        ctx.fill();
        // Glowing temple sanctuary flame
        ctx.fillStyle = p.accentGlow;
        ctx.beginPath();
        ctx.arc(sx, sy - u * 0.75, u * 0.22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = fill;
      } else if (lm.kind === 'waterfall') {
        ctx.fillRect(sx - u * 1.2, sy - u * 2.6, u * 2.4, u * 0.5);
        ctx.fillRect(sx - u * 1.1, sy - u * 2.6, u * 0.42, u * 6.4);
        ctx.fillRect(sx + u * 0.68, sy - u * 2.6, u * 0.42, u * 6.4);
        const wGrad = ctx.createLinearGradient(sx, sy - u * 2.2, sx, sy + u * 4.2);
        wGrad.addColorStop(0, p.accentGlow);
        wGrad.addColorStop(0.6, p.skyHorizon);
        wGrad.addColorStop(1, `${p.mist}00`);
        ctx.fillStyle = wGrad;
        ctx.fillRect(sx - u * 0.42, sy - u * 2.2, u * 0.84, u * 6.6);
        ctx.fillStyle = fill;
      } else if (lm.kind === 'cypress') {
        const sway = Math.sin(state.time * 2.2 + lm.x * 0.4) * u * 0.18;
        ctx.beginPath();
        ctx.moveTo(sx - u * 0.35, sy + u * 2.2);
        ctx.quadraticCurveTo(sx - u * 0.2, sy - u * 1.0, sx + sway, sy - u * 3.1);
        ctx.quadraticCurveTo(sx + u * 0.22, sy - u * 1.0, sx + u * 0.35, sy + u * 2.2);
        ctx.closePath();
        ctx.fill();
      } else if (lm.kind === 'spire') {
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
          ctx.fillStyle = p.accentGlow;
          ctx.fillRect(ox - u * 0.05, sy - oh * 0.78, u * 0.1, u * 0.65);
          ctx.fillStyle = fill;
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
      } else if (lm.kind === 'astrolabe') {
        const cy = sy - u * 2.4;
        const rOuter = u * 2.0;
        const rInner = u * 1.25;
        ctx.save();
        ctx.translate(sx, cy);
        ctx.strokeStyle = fill;
        ctx.lineWidth = Math.max(2, u * 0.16);
        ctx.beginPath();
        ctx.arc(0, 0, rOuter, 0, Math.PI * 2);
        ctx.stroke();

        ctx.rotate(state.time * 0.25);
        ctx.lineWidth = Math.max(1.5, u * 0.1);
        ctx.beginPath();
        ctx.ellipse(0, 0, rInner, rInner * 0.42, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.rotate(-state.time * 0.55);
        ctx.strokeStyle = p.accentGlow;
        ctx.globalAlpha = 0.6;
        ctx.beginPath();
        ctx.ellipse(0, 0, rInner * 0.72, rInner * 0.72, 0, 0, Math.PI * 1.4);
        ctx.stroke();

        ctx.fillStyle = p.accentGlow;
        ctx.globalAlpha = 0.9;
        const dr = u * 0.26;
        ctx.beginPath();
        ctx.moveTo(0, -dr * 1.4);
        ctx.lineTo(dr, 0);
        ctx.lineTo(0, dr * 1.4);
        ctx.lineTo(-dr, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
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
    const stepWorld = Math.max(0.45, (m.worldRight - m.worldLeft) / 96);

    for (let i = 0; i < state.spans.length; i++) {
      const span = state.spans[i];
      if (span.endX < m.worldLeft - 2 || span.startX > m.worldRight + 2) continue;

      const x0 = Math.max(span.startX, m.worldLeft - 2);
      const x1 = Math.min(span.endX, m.worldRight + 2);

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

      // Architectural stepped cliff ledge ribbon
      ctx.beginPath();
      for (let k = 0; k < pts.length; k++) {
        const off = m.ppm * 3.4;
        if (k === 0) ctx.moveTo(pts[k].sx, pts[k].sy + off);
        else ctx.lineTo(pts[k].sx, pts[k].sy + off);
      }
      ctx.strokeStyle = p.terrainCrest;
      ctx.globalAlpha = 0.22;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Embedded glowing cliffside temple alcoves every 16m
      const firstLantern = Math.ceil(x0 / 16) * 16;
      ctx.save();
      for (let lx = firstLantern; lx <= x1 - 1.5; lx += 16) {
        const ly = sampleSpan(span, lx).y - 2.0;
        const sx = worldToScreenX(lx, state.camera, m);
        const sy = worldToScreenY(ly, state.camera, m);
        const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, m.ppm * 1.1);
        g.addColorStop(0, `${p.accentGlow}88`);
        g.addColorStop(1, `${p.accentGlow}00`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(sx, sy, m.ppm * 1.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = p.accentGlow;
        ctx.fillRect(sx - 3, sy - 7, 6, 14);
      }
      ctx.restore();

      // Wind-swaying meadow reeds / desert grasses along crest
      const firstReed = Math.ceil(x0 / 1.8) * 1.8;
      ctx.save();
      ctx.strokeStyle = p.terrainCrest;
      ctx.lineWidth = Math.max(1.3, m.ppm * 0.045);
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.68;
      ctx.beginPath();
      for (let rx = firstReed; rx <= x1 - 0.5; rx += 1.8) {
        const hash = Math.abs(Math.sin(rx * 12.9898) * 43758.5453) % 1;
        if (hash < 0.42) continue;
        const ry = sampleSpan(span, rx).y;
        const sx = worldToScreenX(rx, state.camera, m);
        const sy = worldToScreenY(ry, state.camera, m);
        const hPx = (0.34 + (hash - 0.42) * 0.68) * m.ppm;
        const sway = (Math.sin(state.time * 3.8 + rx * 0.9) * 0.16 + 0.14) * m.ppm;
        ctx.moveTo(sx, sy + 1);
        ctx.quadraticCurveTo(sx + sway * 0.4, sy - hPx * 0.55, sx + sway, sy - hPx);
      }
      ctx.stroke();
      ctx.restore();

      // Sunlit top crest stroke
      ctx.beginPath();
      for (let k = 0; k < pts.length; k++) {
        if (k === 0) ctx.moveTo(pts[k].sx, pts[k].sy);
        else ctx.lineTo(pts[k].sx, pts[k].sy);
      }
      ctx.strokeStyle = p.terrainCrest;
      ctx.lineWidth = Math.max(2.5, m.ppm * 0.13);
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

    if (s.kind === 'banner') {
      ctx.save();
      ctx.strokeStyle = p.archFace;
      ctx.lineWidth = Math.max(2, m.ppm * 0.08);
      ctx.beginPath();
      ctx.moveTo(x0, baseY + 6);
      ctx.lineTo(x0, topY);
      ctx.stroke();

      // Lantern orb
      const glowR = m.ppm * (s.triggered ? 0.9 : 0.45);
      const lGrad = ctx.createRadialGradient(x0, topY, 1, x0, topY, glowR);
      lGrad.addColorStop(0, p.accentGlow);
      lGrad.addColorStop(1, `${p.accentGlow}00`);
      ctx.fillStyle = lGrad;
      ctx.beginPath();
      ctx.arc(x0, topY, glowR, 0, Math.PI * 2);
      ctx.fill();

      // Rippling silk pennant
      const ripple = 1 + (s.ripple ?? 0) * 2.5;
      const len = m.ppm * 1.9;
      const wave = Math.sin(state.time * 7 * ripple + s.id) * m.ppm * 0.22 * ripple;
      ctx.fillStyle = s.triggered ? p.accentGlow : p.accent;
      ctx.globalAlpha = s.triggered ? 0.95 : 0.72;
      ctx.beginPath();
      ctx.moveTo(x0, topY + 3);
      ctx.quadraticCurveTo(x0 - len * 0.5, topY + wave, x0 - len, topY + m.ppm * 0.22 - wave);
      ctx.lineTo(x0, topY + m.ppm * 0.58);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      return;
    }

    if (s.kind === 'bounce') {
      const cx = (x0 + x1) * 0.5;
      const pulse = 1 + 0.09 * Math.sin(state.time * 5.2 + s.id);
      ctx.save();
      const glow = ctx.createRadialGradient(cx, baseY - 6, 4, cx, baseY - 6, sw * 0.95);
      glow.addColorStop(0, `${p.accentGlow}AA`);
      glow.addColorStop(1, `${p.accentGlow}00`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, baseY - 6, sw * 0.95, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = p.archFace;
      ctx.beginPath();
      ctx.roundRect(x0, baseY - m.ppm * 0.34, sw, m.ppm * 0.34, 6);
      ctx.fill();
      ctx.fillStyle = p.accentGlow;
      ctx.beginPath();
      ctx.roundRect(cx - sw * 0.42 * pulse, baseY - m.ppm * 0.48, sw * 0.84 * pulse, m.ppm * 0.16, 4);
      ctx.fill();
      ctx.restore();
      return;
    }

    if (s.kind === 'ring') {
      const cx = (x0 + x1) * 0.5;
      const cy = (baseY + topY) * 0.5;
      const rx = Math.max(8, sw * 0.38);
      const ry = sh * 0.52;
      ctx.save();
      const halo = ctx.createRadialGradient(cx, cy, 4, cx, cy, ry * 1.45);
      halo.addColorStop(0, s.triggered ? `${p.accentGlow}33` : `${p.accentGlow}77`);
      halo.addColorStop(1, `${p.accent}00`);
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, ry * 1.45, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = s.triggered ? p.accentGlow : p.accent;
      ctx.lineWidth = Math.max(3, m.ppm * 0.12);
      ctx.globalAlpha = s.triggered ? 0.42 : 0.96;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (s.kind === 'updraft') {
      ctx.save();
      const colGrad = ctx.createLinearGradient(0, baseY, 0, topY);
      colGrad.addColorStop(0, `${p.accentGlow}00`);
      colGrad.addColorStop(0.3, `${p.accentGlow}28`);
      colGrad.addColorStop(0.8, `${p.accent}1C`);
      colGrad.addColorStop(1, `${p.accentGlow}00`);
      ctx.fillStyle = colGrad;
      ctx.fillRect(x0, topY, sw, sh);

      ctx.strokeStyle = p.accentGlow;
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      for (let k = 0; k < 5; k++) {
        const phase = (state.time * 1.45 + k * 0.23) % 1;
        const fx = x0 + sw * (0.14 + k * 0.18) + Math.sin(state.time * 3 + k) * 4;
        const fy1 = baseY - phase * sh;
        const fy0 = Math.min(baseY, fy1 + Math.min(sh * 0.34, 52));
        ctx.globalAlpha = Math.sin(phase * Math.PI) * 0.72;
        ctx.beginPath();
        ctx.moveTo(fx, fy0);
        ctx.lineTo(fx, fy1);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (s.kind === 'bridge') {
      const fallPx = (s.fallOffset ?? 0) * m.ppm;
      if (fallPx > m.height + 100) return;
      const shakeY = s.triggered && !s.collapsed ? Math.sin(state.time * 75) * 2.5 : 0;
      const slabs = 3;
      const gap = 3;
      const slabW = (sw - gap * (slabs - 1)) / slabs;

      ctx.save();
      ctx.globalAlpha = s.collapsed ? Math.max(0, 1 - (s.fallOffset ?? 0) / 14) : 1;
      for (let k = 0; k < slabs; k++) {
        const sx = x0 + k * (slabW + gap);
        const drop = fallPx * (1 + k * 0.18);
        const sy = topY + shakeY + drop;
        ctx.fillStyle = p.archFace;
        ctx.fillRect(sx, sy, slabW, sh);
        ctx.fillStyle = p.archTop;
        ctx.fillRect(sx, sy, slabW, Math.max(3, sh * 0.28));
        ctx.fillStyle = p.archShade;
        ctx.fillRect(sx, sy + sh * 0.72, slabW, sh * 0.28);
      }
      ctx.restore();
      return;
    }

    if (s.kind === 'platform') {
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

      ctx.fillStyle = p.archFace;
      ctx.fillRect(x0, topY, sw, sh);
      ctx.fillStyle = p.archShade;
      ctx.fillRect(x0, baseY - sh * 0.28, sw, sh * 0.28);
      ctx.fillStyle = p.archTop;
      ctx.fillRect(x0, topY, sw, Math.max(3, sh * 0.24));
      return;
    }

    if (s.kind === 'arch') {
      const clearance = s.clearance ?? 1.18;
      const lintelBotY = worldToScreenY(s.y + clearance, state.camera, m);
      const lintelH = lintelBotY - topY;
      const pillarW = Math.max(6, m.ppm * 0.32);

      ctx.save();
      ctx.fillStyle = p.archShade;
      ctx.globalAlpha = 0.72;
      ctx.fillRect(x0, lintelBotY, pillarW, baseY - lintelBotY + 8);
      ctx.fillRect(x1 - pillarW, lintelBotY, pillarW, baseY - lintelBotY + 8);
      ctx.restore();

      ctx.fillStyle = p.archFace;
      ctx.fillRect(x0, topY, sw, lintelH);
      ctx.fillStyle = p.archShade;
      ctx.fillRect(x0, lintelBotY - Math.max(3, lintelH * 0.22), sw, Math.max(3, lintelH * 0.22));
      ctx.fillStyle = p.archTop;
      ctx.fillRect(x0, topY, sw, Math.max(3, lintelH * 0.22));
      ctx.fillStyle = p.accentGlow;
      ctx.fillRect(x0 + sw * 0.22, lintelBotY - 2, sw * 0.56, 2);
      return;
    }

    if (s.kind === 'ribbon') {
      const endY = s.endY ?? s.y;
      const startSy = worldToScreenY(s.y, state.camera, m);
      const endSy = worldToScreenY(endY, state.camera, m);
      const postW = Math.max(4, m.ppm * 0.18);

      ctx.fillStyle = p.archFace;
      ctx.fillRect(x0 - postW * 0.5, startSy, postW, m.height - startSy + 10);
      ctx.fillRect(x1 - postW * 0.5, endSy, postW, m.height - endSy + 10);
      ctx.fillStyle = p.accentGlow;
      ctx.beginPath();
      ctx.arc(x0, startSy, postW * 0.9, 0, Math.PI * 2);
      ctx.arc(x1, endSy, postW * 0.9, 0, Math.PI * 2);
      ctx.fill();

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
      ctx.lineWidth = Math.max(4, m.ppm * 0.24);
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.45;
      ctx.stroke();

      ctx.strokeStyle = p.accentGlow;
      ctx.lineWidth = Math.max(2, m.ppm * 0.09);
      ctx.globalAlpha = 0.98;
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (s.kind === 'monolith') {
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

      ctx.beginPath();
      ctx.moveTo(x0 + sw * 0.5, topY);
      ctx.lineTo(x1 - sw * 0.06, topY + sh * 0.08);
      ctx.lineTo(x1, baseY + 12);
      ctx.lineTo(x0 + sw * 0.5, baseY + 12);
      ctx.closePath();
      ctx.fillStyle = p.archShade;
      ctx.fill();

      ctx.strokeStyle = s.triggered ? p.accentGlow : p.accent;
      ctx.lineWidth = Math.max(2.5, m.ppm * 0.1);
      ctx.beginPath();
      ctx.moveTo(x0 + 1, baseY - sh * 0.12);
      ctx.lineTo(x0 + sw * 0.06, topY + sh * 0.14);
      ctx.stroke();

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
      const gGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, ry * 1.3);
      gGrad.addColorStop(0, s.triggered ? `${p.accentGlow}55` : `${p.accentGlow}88`);
      gGrad.addColorStop(1, `${p.accent}00`);
      ctx.fillStyle = gGrad;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx * 2.0, ry * 1.3, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = s.triggered ? p.accentGlow : p.accent;
      ctx.lineWidth = Math.max(2.5, m.ppm * 0.1);
      ctx.globalAlpha = s.triggered ? 0.45 : 0.96;
      ctx.beginPath();
      ctx.moveTo(cx, cy - ry * pulse);
      ctx.lineTo(cx + rx * pulse, cy);
      ctx.lineTo(cx, cy + ry * pulse);
      ctx.lineTo(cx - rx * pulse, cy);
      ctx.closePath();
      ctx.stroke();

      ctx.strokeStyle = p.accentGlow;
      ctx.lineWidth = 1.2;
      ctx.globalAlpha = s.triggered ? 0.25 : 0.78;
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
      const cx = (x0 + x1) * 0.5;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x0, baseY);
      ctx.lineTo(x0 + sw * 0.15, topY + sh * 0.2);
      ctx.lineTo(cx, topY);
      ctx.lineTo(x1 - sw * 0.15, topY + sh * 0.2);
      ctx.lineTo(x1, baseY);
      ctx.closePath();
      ctx.fillStyle = p.accent;
      ctx.globalAlpha = 0.52;
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(cx, topY);
      ctx.lineTo(x0 + sw * 0.15, topY + sh * 0.2);
      ctx.lineTo(cx, baseY);
      ctx.closePath();
      ctx.fillStyle = p.accentGlow;
      ctx.globalAlpha = 0.62;
      ctx.fill();

      ctx.strokeStyle = p.accentGlow;
      ctx.lineWidth = 1.8;
      ctx.globalAlpha = 0.94;
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (s.kind === 'boulder') {
      const cx = (x0 + x1) * 0.5;
      const rad = Math.max(8, sw * 0.5);
      const cy = baseY - rad;
      const rot = s.rot ?? 0;

      ctx.save();
      ctx.translate(cx, cy);
      // Warm menacing danger aura
      const aura = ctx.createRadialGradient(0, 0, rad * 0.4, 0, 0, rad * 1.65);
      aura.addColorStop(0, `${p.hazardGlow}66`);
      aura.addColorStop(1, `${p.hazardGlow}00`);
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, rad * 1.65, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(rot);
      // Faceted octagon stone boulder
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const jitter = k % 2 === 0 ? 1.0 : 0.91;
        const px = Math.cos(a) * rad * jitter;
        const py = Math.sin(a) * rad * jitter;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = p.hazard;
      ctx.fill();
      ctx.strokeStyle = p.hazardGlow;
      ctx.lineWidth = Math.max(1.8, rad * 0.09);
      ctx.stroke();

      // Carved glowing energy rune cross inside rolling boulder
      ctx.strokeStyle = p.accentGlow;
      ctx.lineWidth = Math.max(1.5, rad * 0.08);
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.moveTo(-rad * 0.48, 0);
      ctx.lineTo(rad * 0.48, 0);
      ctx.moveTo(0, -rad * 0.48);
      ctx.lineTo(0, rad * 0.48);
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (s.kind === 'hazard') {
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
    const beam = ctx.createLinearGradient(sx, baseY, sx, 0);
    beam.addColorStop(0, `${p.accentGlow}77`);
    beam.addColorStop(1, `${p.accentGlow}00`);
    ctx.fillStyle = beam;
    ctx.fillRect(sx - m.ppm * 1.2, 0, m.ppm * 2.4, baseY);

    ctx.fillStyle = p.archFace;
    ctx.fillRect(sx - m.ppm * 1.4, baseY - gateH, colW, gateH + 20);
    ctx.fillRect(sx + m.ppm * 0.75, baseY - gateH, colW, gateH + 20);

    ctx.fillStyle = p.archTop;
    ctx.fillRect(sx - m.ppm * 1.7, baseY - gateH - m.ppm * 0.65, m.ppm * 3.4, m.ppm * 0.65);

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

      ctx.globalAlpha = alpha * 0.44;
      ctx.fillStyle = p.accentGlow;
      ctx.beginPath();
      ctx.arc(sx, sy, r * 2.1, 0, Math.PI * 2);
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

  private drawGhostCompanion(
    ctx: CanvasRenderingContext2D,
    state: RunState,
    p: WorldPalette,
    m: ViewportMetrics
  ): void {
    const g = sampleGhostAt(state.ghostPlayback, state.time);
    if (!g) return;
    if (g.x < m.worldLeft - 2 || g.x > m.worldRight + 2) return;
    const sx = worldToScreenX(g.x, state.camera, m);
    const sy = worldToScreenY(g.y, state.camera, m);
    const u = m.ppm;

    ctx.save();
    ctx.translate(sx, sy);
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = p.accentGlow;
    ctx.beginPath();
    ctx.moveTo(-u * 0.32, -u * 0.25);
    ctx.quadraticCurveTo(-u * 0.18, -u * 1.15, 0, -u * 1.32);
    ctx.quadraticCurveTo(u * 0.2, -u * 1.15, u * 0.28, -u * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -u * 1.42, u * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawAfterimages(
    ctx: CanvasRenderingContext2D,
    state: RunState,
    p: WorldPalette,
    m: ViewportMetrics
  ): void {
    const u = m.ppm;
    ctx.save();
    for (let i = 0; i < state.afterimages.length; i++) {
      const a = state.afterimages[i];
      if (!a.active || a.life <= 0) continue;
      const t = a.life / a.maxLife;
      const sx = worldToScreenX(a.x, state.camera, m);
      const sy = worldToScreenY(a.y, state.camera, m);
      ctx.save();
      ctx.translate(sx, sy);
      if (a.spinAngle > 0.01) {
        ctx.translate(0, -u * 0.85);
        ctx.rotate(-a.spinAngle);
        ctx.translate(0, u * 0.85);
      }
      ctx.rotate(-a.leanAngle);
      ctx.globalAlpha = t * 0.42;
      ctx.fillStyle = state.overdrive ? p.accentGlow : p.accent;
      if (a.sliding) {
        ctx.beginPath();
        ctx.moveTo(-u * 0.48, -u * 0.05);
        ctx.lineTo(-u * 0.1, -u * 0.7);
        ctx.lineTo(u * 0.36, -u * 0.5);
        ctx.lineTo(u * 0.5, -u * 0.05);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(-u * 0.34, -u * 0.32);
        ctx.quadraticCurveTo(-u * 0.2, -u * 1.15, 0, -u * 1.32);
        ctx.quadraticCurveTo(u * 0.22, -u * 1.15, u * 0.3, -u * 0.38);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.arc(u * 0.03, -u * 1.42, u * 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  private drawHeroAura(
    ctx: CanvasRenderingContext2D,
    state: RunState,
    p: WorldPalette,
    m: ViewportMetrics
  ): void {
    const strength = state.overdrive ? 0.55 : state.flow * 0.28;
    if (strength < 0.08) return;
    const sx = worldToScreenX(state.runner.x, state.camera, m);
    const sy = worldToScreenY(state.runner.y + 0.9, state.camera, m);
    const rad = m.ppm * (state.overdrive ? 3.2 : 2.1);
    const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, rad);
    g.addColorStop(0, p.accentGlow);
    g.addColorStop(1, `${p.accentGlow}00`);
    ctx.save();
    ctx.globalAlpha = strength;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, rad, 0, Math.PI * 2);
    ctx.fill();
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
    const scarfColor = lerpHex(p.scarfBase, p.scarfFlow, state.overdrive ? 1.0 : state.flow);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (state.flow > 0.28 || state.runner.gliding || state.overdrive) {
      ctx.beginPath();
      for (let i = 0; i < scarf.length; i++) {
        const sx = worldToScreenX(scarf[i].x, state.camera, m);
        const sy = worldToScreenY(scarf[i].y, state.camera, m);
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.strokeStyle = p.accentGlow;
      ctx.globalAlpha = state.overdrive ? 0.65 : Math.max(0.18, (state.flow - 0.22) * 0.48);
      ctx.lineWidth = Math.max(7, m.ppm * (state.overdrive ? 0.46 : 0.34));
      ctx.stroke();
    }

    ctx.globalAlpha = 0.96;
    ctx.strokeStyle = scarfColor;
    for (let i = 1; i < scarf.length; i++) {
      const a = scarf[i - 1];
      const b = scarf[i];
      const t = i / scarf.length;
      ctx.lineWidth = Math.max(1.5, m.ppm * (0.22 * (state.overdrive ? 1.3 : 1.0) * (1 - t * 0.72)));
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

    // Orbiting Aegis Flow Shield Ring (world-aligned around hero center)
    if (r.hasShield && !state.isTitleDemo) {
      ctx.save();
      ctx.translate(sx, sy - u * 0.88);
      const pulse = 1 + 0.05 * Math.sin(state.time * 4.5);
      ctx.rotate(Math.sin(state.time * 2.2) * 0.22);
      ctx.strokeStyle = p.accentGlow;
      ctx.lineWidth = Math.max(1.8, u * 0.06);
      ctx.globalAlpha = 0.68;
      ctx.beginPath();
      ctx.ellipse(0, 0, u * 0.92 * pulse, u * 0.96 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Orbiting shield crest diamond
      const ox = Math.cos(state.time * 3.4) * u * 0.92 * pulse;
      const oy = Math.sin(state.time * 3.4) * u * 0.96 * pulse;
      ctx.fillStyle = '#FFFFFF';
      ctx.globalAlpha = 0.95;
      ctx.beginPath();
      ctx.arc(ox, oy, Math.max(2.5, u * 0.09), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(sx, sy);

    if (r.spinAngle > 0.01) {
      ctx.translate(0, -u * 0.85);
      ctx.rotate(-r.spinAngle);
      ctx.translate(0, u * 0.85);
    }

    ctx.rotate(-r.leanAngle);
    ctx.scale(r.squashX, r.squashY);

    if (r.dashing || state.overdrive) {
      const len = r.dashing ? 2.6 : 1.7;
      const streak = ctx.createLinearGradient(-u * len, -u * 0.8, 0, -u * 0.8);
      streak.addColorStop(0, `${p.accentGlow}00`);
      streak.addColorStop(1, r.dashing ? `${p.accentGlow}CC` : `${p.accentGlow}66`);
      ctx.fillStyle = streak;
      ctx.beginPath();
      ctx.moveTo(-u * len, -u * 0.85);
      ctx.lineTo(u * 0.35, -u * 1.45);
      ctx.lineTo(u * 0.35, -u * 0.25);
      ctx.closePath();
      ctx.fill();
    }

    if (r.gliding) {
      ctx.save();
      ctx.fillStyle = p.heroBody;
      ctx.beginPath();
      ctx.moveTo(u * 0.28, -u * 1.25);
      ctx.quadraticCurveTo(-u * 0.55, -u * 1.38, -u * 1.22, -u * 0.82);
      ctx.quadraticCurveTo(-u * 0.45, -u * 0.58, u * 0.16, -u * 0.56);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = p.accentGlow;
      ctx.lineWidth = Math.max(1.8, u * 0.08);
      ctx.globalAlpha = 0.92;
      ctx.beginPath();
      ctx.moveTo(u * 0.26, -u * 1.24);
      ctx.quadraticCurveTo(-u * 0.52, -u * 1.36, -u * 1.2, -u * 0.82);
      ctx.stroke();
      ctx.restore();
    }

    if (r.sliding) {
      ctx.fillStyle = p.heroBody;
      ctx.beginPath();
      ctx.moveTo(-u * 0.54, -u * 0.04);
      ctx.lineTo(-u * 0.12, -u * 0.74);
      ctx.lineTo(u * 0.4, -u * 0.52);
      ctx.lineTo(u * 0.56, -u * 0.04);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.arc(u * 0.08, -u * 0.68, u * 0.21, 0, Math.PI * 2);
      ctx.fill();
      // Glowing visor eye
      ctx.fillStyle = p.accentGlow;
      ctx.beginPath();
      ctx.arc(u * 0.19, -u * 0.7, Math.max(2, u * 0.055), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    // 2-Segment Articulated Running Legs (thigh + knee + shin!)
    ctx.strokeStyle = p.heroBody;
    ctx.lineWidth = Math.max(2.6, u * 0.125);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let leg = 0; leg < 2; leg++) {
      const phase = r.grounded ? r.runPhase + leg * Math.PI : leg === 0 ? 0.55 : 3.5;
      const hipX = 0;
      const hipY = -u * 0.58;
      const thighAngle = Math.sin(phase) * 0.68;
      const kneeBend = Math.max(0, -Math.cos(phase)) * 0.95 + (r.grounded ? 0.12 : 0.42);
      const kneeX = hipX + Math.sin(thighAngle) * u * 0.31;
      const kneeY = hipY + Math.cos(thighAngle) * u * 0.31;
      const footX = kneeX + Math.sin(thighAngle - kneeBend) * u * 0.29;
      const footY = Math.min(-u * 0.02, kneeY + Math.cos(thighAngle - kneeBend) * u * 0.29);

      ctx.beginPath();
      ctx.moveTo(hipX, hipY);
      ctx.lineTo(kneeX, kneeY);
      ctx.lineTo(footX, footY);
      ctx.stroke();
    }

    // Layered Traveler Cloak with embroidered luminous hem
    const hemWave = Math.sin(state.time * 12) * u * 0.04;
    ctx.fillStyle = p.heroBody;
    ctx.beginPath();
    ctx.moveTo(-u * 0.38, -u * 0.34 + hemWave);
    ctx.quadraticCurveTo(-u * 0.24, -u * 1.18, 0, -u * 1.34);
    ctx.quadraticCurveTo(u * 0.26, -u * 1.18, u * 0.34, -u * 0.40 - hemWave);
    ctx.quadraticCurveTo(0, -u * 0.30, -u * 0.38, -u * 0.34 + hemWave);
    ctx.closePath();
    ctx.fill();

    // Embroidered luminous cloak hem
    const trimColor = lerpHex(p.scarfBase, p.accentGlow, state.overdrive ? 1.0 : state.flow);
    ctx.strokeStyle = trimColor;
    ctx.lineWidth = Math.max(1.6, u * 0.065);
    ctx.beginPath();
    ctx.moveTo(-u * 0.36, -u * 0.36 + hemWave);
    ctx.quadraticCurveTo(0, -u * 0.32, u * 0.32, -u * 0.42 - hemWave);
    ctx.stroke();

    // Hooded head + trailing hood crest
    ctx.fillStyle = p.heroBody;
    ctx.beginPath();
    ctx.arc(u * 0.03, -u * 1.44, u * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-u * 0.06, -u * 1.60);
    ctx.lineTo(-u * 0.30, -u * 1.45);
    ctx.lineTo(u * 0.04, -u * 1.28);
    ctx.closePath();
    ctx.fill();

    // Expressive glowing forward visor eye
    ctx.fillStyle = p.accentGlow;
    ctx.beginPath();
    ctx.ellipse(u * 0.16, -u * 1.45, Math.max(2.2, u * 0.065), Math.max(1.5, u * 0.042), -0.15, 0, Math.PI * 2);
    ctx.fill();

    // Luminous scarf collar band
    ctx.strokeStyle = trimColor;
    ctx.lineWidth = Math.max(1.8, u * 0.08);
    ctx.beginPath();
    ctx.moveTo(-u * 0.17, -u * 1.19);
    ctx.quadraticCurveTo(u * 0.04, -u * 1.11, u * 0.23, -u * 1.19);
    ctx.stroke();

    ctx.restore();
  }

  private drawSpeedLines(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    state: RunState,
    p: WorldPalette
  ): void {
    const intensity = Math.max(
      state.overdrive ? 0.55 : 0,
      state.runner.dashing ? 0.72 : 0,
      Math.max(0, (state.runner.vx - 19.5) / 14) * 0.48
    );
    if (intensity <= 0.04) return;

    const cx = w * 0.5;
    const cy = h * 0.5;
    const maxR = Math.hypot(cx, cy);
    ctx.save();
    ctx.strokeStyle = p.accentGlow;
    ctx.lineCap = 'round';
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + Math.sin(state.time * 16 + i) * 0.04;
      const pulse = 0.5 + 0.5 * Math.sin(state.time * 24 + i * 2.3);
      const r0 = maxR * (0.70 + pulse * 0.12);
      const r1 = maxR * 1.08;
      ctx.globalAlpha = intensity * (0.14 + pulse * 0.22);
      ctx.lineWidth = 1.4 + pulse * 1.4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.stroke();
    }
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

      if (pt.kind === 'wind') {
        const len = pt.size * m.ppm * 1.5;
        ctx.strokeStyle = pt.color;
        ctx.globalAlpha = Math.sin(t * Math.PI) * 0.3;
        ctx.lineWidth = 1.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + len, sy);
        ctx.stroke();
        continue;
      }

      ctx.globalAlpha = t * (pt.kind === 'dust' ? 0.55 : 0.9);
      if (pt.kind === 'ring') {
        const radius = (pt.size + (1 - t) * 2.6) * m.ppm;
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = Math.max(1.5, t * 3.5);
        ctx.beginPath();
        ctx.arc(sx, sy, radius, 0, Math.PI * 2);
        ctx.stroke();
      } else if (pt.kind === 'shard' || pt.kind === 'petal') {
        const r = pt.size * m.ppm * (pt.kind === 'petal' ? 0.9 : t);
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
