import * as THREE from 'three';
import type { WorldId } from '../core/types.ts';
import { WORLD_PALETTES } from '../world/palettes.ts';

export interface WorldTextureSet {
  stoneMap: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  stoneRoughness: THREE.CanvasTexture;
  corniceMap: THREE.CanvasTexture;
  corniceBump: THREE.CanvasTexture;
  crestMap: THREE.CanvasTexture;
  crestBump: THREE.CanvasTexture;
  runeMap: THREE.CanvasTexture;
  runeEmissive: THREE.CanvasTexture;
  runeBump: THREE.CanvasTexture;
  waterNormal: THREE.CanvasTexture;
  planetMap: THREE.CanvasTexture;
  planetRingMap: THREE.CanvasTexture;
  dispose: () => void;
}

export interface SharedVfxTextures {
  slashMap: THREE.CanvasTexture;
  glowMap: THREE.CanvasTexture;
  dispose: () => void;
}

function hash2(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

function makeCanvas(w: number, h = w): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function wrapTex(
  canvas: HTMLCanvasElement,
  colorSpace: THREE.ColorSpace,
  rx = 1,
  ry = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = colorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function hexShift(hex: string, lumDelta: number): string {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  const r = Math.max(0, Math.min(255, Math.round(((num >> 16) & 255) + lumDelta * 255)));
  const g = Math.max(0, Math.min(255, Math.round(((num >> 8) & 255) + lumDelta * 255)));
  const b = Math.max(0, Math.min(255, Math.round((num & 255) + lumDelta * 255)));
  return `rgb(${r},${g},${b})`;
}

/**
 * Generates weathered ancient carved ashlar masonry WITHOUT harsh cartoon borders
 * or baked frieze stripes — monumental sandstone, marble, or dark basalt blocks
 * with subtle recessed mortar, sedimentary striations, and high matte roughness.
 */
function buildStoneTextures(worldId: WorldId, seed: number): {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const S = 512;
  const p = WORLD_PALETTES[worldId];
  const [albedoC, aCtx] = makeCanvas(S);
  const [bumpC, bCtx] = makeCanvas(S);
  const [roughC, rCtx] = makeCanvas(S);

  const baseTone = worldId === 'observatory' ? hexShift(p.archFace, -0.05) : hexShift(p.archFace, -0.08);
  const mortarTone = worldId === 'observatory' ? '#0C1220' : hexShift(p.archShade, -0.08);

  aCtx.fillStyle = mortarTone;
  aCtx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#383838';
  bCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = '#EAEAEA';
  rCtx.fillRect(0, 0, S, S);

  // 4 tall courses of irregular monumental stone slabs
  const rows = 4;
  const rowH = S / rows;
  const splitPatterns = [
    [0, 0.34, 0.72, 1.0],
    [0, 0.22, 0.56, 0.84, 1.0],
    [0, 0.42, 0.76, 1.0],
    [0, 0.28, 0.63, 1.0],
  ];

  for (let row = 0; row < rows; row++) {
    const by = row * rowH;
    const splits = splitPatterns[row];
    for (let col = 0; col < splits.length - 1; col++) {
      const bx0 = splits[col] * S;
      const bx1 = splits[col + 1] * S;
      const bw = bx1 - bx0;
      const m = 2;
      const j = (hash2(col + 3, row + 7, seed) - 0.5) * 0.085;

      // Subtle vertical stone gradient per slab (warm top catchlight -> cool shadowed base)
      const bg = aCtx.createLinearGradient(0, by, 0, by + rowH);
      bg.addColorStop(0, hexShift(baseTone, 0.045 + j));
      bg.addColorStop(0.55, hexShift(baseTone, j));
      bg.addColorStop(1, hexShift(baseTone, -0.055 + j));
      aCtx.fillStyle = bg;
      aCtx.fillRect(bx0 + m, by + m, bw - m * 2, rowH - m * 2);

      // Soft chiseled top bevel & recessed bottom lip (very subtle, never cartoon black!)
      aCtx.fillStyle = 'rgba(255,244,225,0.08)';
      aCtx.fillRect(bx0 + m, by + m, bw - m * 2, 3);
      aCtx.fillStyle = 'rgba(8,6,14,0.16)';
      aCtx.fillRect(bx0 + m, by + rowH - m - 4, bw - m * 2, 4);

      const bv = 158 + Math.round(j * 180);
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(bx0 + m, by + m, bw - m * 2, rowH - m * 2);
      bCtx.fillStyle = 'rgba(255,255,255,0.18)';
      bCtx.fillRect(bx0 + m, by + m, bw - m * 2, 3);

      const rv = 212 + Math.round(hash2(col, row + 9, seed) * 32); // Matte 0.83–0.96 roughness
      rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rCtx.fillRect(bx0 + m, by + m, bw - m * 2, rowH - m * 2);
    }
  }

  // Natural sedimentary strata bands across entire slab face
  for (let i = 0; i < 65; i++) {
    const sy = hash2(i, 12, seed) * S;
    const sh = 2 + hash2(i, 13, seed) * 9;
    const light = hash2(i, 14, seed) > 0.5;
    aCtx.fillStyle = light ? 'rgba(255,240,210,0.032)' : 'rgba(10,8,16,0.05)';
    aCtx.fillRect(0, sy, S, sh);
    bCtx.fillStyle = light ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)';
    bCtx.fillRect(0, sy, S, sh * 0.6);
  }

  // Hairline weathering cracks & mineral flecks
  aCtx.lineCap = 'round';
  for (let i = 0; i < 20; i++) {
    let cx = hash2(i, 20, seed) * S;
    let cy = hash2(i, 21, seed) * S;
    aCtx.strokeStyle = 'rgba(10,8,16,0.14)';
    aCtx.lineWidth = 1.4;
    aCtx.beginPath();
    aCtx.moveTo(cx, cy);
    for (let s = 0; s < 4; s++) {
      cx += (hash2(i * 4 + s, 22, seed) - 0.5) * 34;
      cy += (hash2(i * 4 + s, 23, seed) - 0.2) * 24;
      aCtx.lineTo(cx, cy);
    }
    aCtx.stroke();
  }
  for (let i = 0; i < 700; i++) {
    const gx = hash2(i, 1, seed) * S;
    const gy = hash2(i, 2, seed) * S;
    const gs = 1 + hash2(i, 3, seed) * 4;
    aCtx.fillStyle = hash2(i, 4, seed) > 0.5 ? 'rgba(255,245,220,0.04)' : 'rgba(8,6,14,0.065)';
    aCtx.fillRect(gx, gy, gs, gs);
    bCtx.fillStyle = hash2(i, 4, seed) > 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.09)';
    bCtx.fillRect(gx, gy, gs, gs);
  }

  return {
    map: wrapTex(albedoC, THREE.SRGBColorSpace, 1, 1),
    bump: wrapTex(bumpC, THREE.NoColorSpace, 1, 1),
    roughness: wrapTex(roughC, THREE.NoColorSpace, 1, 1),
  };
}

/**
 * Dedicated carved horizontal temple cornice strip (subtle relief key-pattern frieze + lower trim)
 * applied ONLY as a crisp 0.78m molding beneath bridge decks — never tiled on tower walls.
 */
function buildCorniceTextures(worldId: WorldId): {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const W = 512;
  const H = 128;
  const p = WORLD_PALETTES[worldId];
  const [albedoC, aCtx] = makeCanvas(W, H);
  const [bumpC, bCtx] = makeCanvas(W, H);

  const face = hexShift(p.archFace, worldId === 'observatory' ? -0.02 : -0.04);
  const deep = hexShift(p.archShade, -0.06);
  const top = hexShift(p.archTop, worldId === 'observatory' ? -0.14 : -0.10);

  // Subtle carved gradient stone band
  const g = aCtx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, top);
  g.addColorStop(0.22, face);
  g.addColorStop(0.84, face);
  g.addColorStop(1, deep);
  aCtx.fillStyle = g;
  aCtx.fillRect(0, 0, W, H);

  bCtx.fillStyle = '#B8B8B8';
  bCtx.fillRect(0, 0, W, H);

  // Top overhang highlight & shadow groove
  aCtx.fillStyle = 'rgba(255,246,225,0.22)';
  aCtx.fillRect(0, 0, W, 10);
  aCtx.fillStyle = 'rgba(8,6,14,0.34)';
  aCtx.fillRect(0, 18, W, 8);
  aCtx.fillRect(0, H - 18, W, 10);
  bCtx.fillStyle = '#404040';
  bCtx.fillRect(0, 18, W, 8);
  bCtx.fillRect(0, H - 18, W, 10);

  // Low-contrast engraved temple meander (subtle carved stone shadow, NOT bold cartoon lines!)
  const units = 8;
  const uw = W / units;
  const drawMeander = (c: CanvasRenderingContext2D, color: string, lw: number, ox: number, offY = 0): void => {
    c.strokeStyle = color;
    c.lineWidth = lw;
    c.lineCap = 'square';
    c.lineJoin = 'miter';
    c.beginPath();
    c.moveTo(ox, H - 30 + offY);
    c.lineTo(ox + 10, H - 30 + offY);
    c.lineTo(ox + 10, 34 + offY);
    c.lineTo(ox + uw - 10, 34 + offY);
    c.lineTo(ox + uw - 10, H - 38 + offY);
    c.lineTo(ox + 26, H - 38 + offY);
    c.lineTo(ox + 26, 48 + offY);
    c.lineTo(ox + uw - 26, 48 + offY);
    c.stroke();
  };
  for (let u = 0; u < units; u++) {
    const ox = u * uw;
    // Highlight bevel offset slightly downward for chiseled illusion
    drawMeander(aCtx, 'rgba(255,242,216,0.14)', 4, ox, 3);
    drawMeander(aCtx, worldId === 'observatory' ? 'rgba(8,14,28,0.52)' : 'rgba(28,14,12,0.38)', 5, ox, 0);
    drawMeander(bCtx, '#383838', 6, ox, 0);
  }

  // Subtle bronze / antique gold molding strip at base of cornice
  if (worldId === 'observatory') {
    aCtx.fillStyle = 'rgba(196,158,88,0.72)';
    aCtx.fillRect(0, H - 10, W, 5);
  } else {
    aCtx.fillStyle = 'rgba(255,214,148,0.28)';
    aCtx.fillRect(0, H - 8, W, 4);
  }

  return {
    map: wrapTex(albedoC, THREE.SRGBColorSpace, 1, 1),
    bump: wrapTex(bumpC, THREE.NoColorSpace, 1, 1),
  };
}

function buildCrestTextures(worldId: WorldId, seed: number): {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const S = 512;
  const p = WORLD_PALETTES[worldId];
  const [albedoC, aCtx] = makeCanvas(S);
  const [bumpC, bCtx] = makeCanvas(S);

  const baseDelta = worldId === 'observatory' ? -0.28 : worldId === 'sanctum' ? -0.18 : -0.26;
  aCtx.fillStyle = hexShift(p.archShade, -0.14);
  aCtx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#525252';
  bCtx.fillRect(0, 0, S, S);

  // Rich weathered ancient flagstones with tonal variation and natural stone grain
  const cols = 4;
  const rows = 4;
  const cw = S / cols;
  const rh = S / rows;
  for (let r = 0; r < rows; r++) {
    const off = r % 2 === 1 ? cw * 0.5 : 0;
    for (let c = -1; c <= cols; c++) {
      const j = (hash2(c + 5, r + 3, seed + 11) - 0.5) * 0.11;
      const g = aCtx.createLinearGradient(0, r * rh, 0, (r + 1) * rh);
      g.addColorStop(0, hexShift(p.terrainCrest, baseDelta + j + 0.04));
      g.addColorStop(1, hexShift(p.terrainCrest, baseDelta + j - 0.05));
      aCtx.fillStyle = g;
      aCtx.fillRect(c * cw + off + 4, r * rh + 4, cw - 8, rh - 8);
      aCtx.strokeStyle = 'rgba(255,232,190,0.10)';
      aCtx.lineWidth = 2;
      aCtx.strokeRect(c * cw + off + 5, r * rh + 5, cw - 10, rh - 10);
      bCtx.fillStyle = `rgb(${156 + Math.round(j * 180)},${156 + Math.round(j * 180)},${156 + Math.round(j * 180)})`;
      bCtx.fillRect(c * cw + off + 4, r * rh + 4, cw - 8, rh - 8);
    }
  }

  // Subtle front-and-rear edge ambient occlusion gradient for grounded 2.5D depth
  const edgeAo = aCtx.createLinearGradient(0, 0, 0, S);
  edgeAo.addColorStop(0, 'rgba(10, 6, 14, 0.36)');
  edgeAo.addColorStop(0.18, 'rgba(10, 6, 14, 0.0)');
  edgeAo.addColorStop(0.80, 'rgba(10, 6, 14, 0.0)');
  edgeAo.addColorStop(1, 'rgba(10, 6, 14, 0.42)');
  aCtx.fillStyle = edgeAo;
  aCtx.fillRect(0, 0, S, S);

  // World surface character: golden sand drifts, temple moss, or subtle gold astral inlay
  if (worldId === 'dunes') {
    for (let y = 0; y < S; y += 18) {
      aCtx.strokeStyle = 'rgba(255,224,162,0.16)';
      aCtx.lineWidth = 6;
      bCtx.strokeStyle = 'rgba(255,255,255,0.18)';
      bCtx.lineWidth = 5;
      aCtx.beginPath();
      bCtx.beginPath();
      for (let x = 0; x <= S; x += 32) {
        const wy = y + Math.sin((x / S) * Math.PI * 4 + y * 0.05) * 4;
        if (x === 0) {
          aCtx.moveTo(x, wy);
          bCtx.moveTo(x, wy);
        } else {
          aCtx.lineTo(x, wy);
          bCtx.lineTo(x, wy);
        }
      }
      aCtx.stroke();
      bCtx.stroke();
    }
  } else if (worldId === 'sanctum') {
    for (let i = 0; i < 140; i++) {
      const mx = hash2(i, 7, seed) * S;
      const my = (Math.floor(hash2(i, 8, seed) * 4) * rh) + (hash2(i, 9, seed) - 0.5) * 14;
      aCtx.fillStyle = 'rgba(46,112,86,0.24)';
      aCtx.beginPath();
      aCtx.arc(mx, my, 4 + hash2(i, 10, seed) * 6, 0, Math.PI * 2);
      aCtx.fill();
    }
  } else {
    aCtx.strokeStyle = 'rgba(196,158,92,0.34)';
    aCtx.lineWidth = 2;
    aCtx.strokeRect(18, 18, S - 36, S - 36);
  }

  return {
    map: wrapTex(albedoC, THREE.SRGBColorSpace, 1, 1),
    bump: wrapTex(bumpC, THREE.NoColorSpace, 1, 1),
  };
}

function buildRuneTextures(worldId: WorldId): {
  map: THREE.CanvasTexture;
  emissive: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const S = 512;
  const p = WORLD_PALETTES[worldId];
  const [albedoC, aCtx] = makeCanvas(S);
  const [emC, eCtx] = makeCanvas(S);
  const [bumpC, bCtx] = makeCanvas(S);

  aCtx.fillStyle = hexShift(p.terrainMain, -0.10);
  aCtx.fillRect(0, 0, S, S);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#A0A0A0';
  bCtx.fillRect(0, 0, S, S);

  // Subtle carved border frame
  aCtx.strokeStyle = hexShift(p.archShade, -0.12);
  aCtx.lineWidth = 8;
  aCtx.strokeRect(44, 18, S - 88, S - 36);

  // Crisp glowing ancient vertical runes down center
  const drawGlyph = (c: CanvasRenderingContext2D, idx: number, cy: number): void => {
    const cx = S * 0.5;
    c.beginPath();
    if (idx % 4 === 0) {
      c.moveTo(cx, cy - 34);
      c.lineTo(cx + 28, cy);
      c.lineTo(cx, cy + 34);
      c.lineTo(cx - 28, cy);
      c.closePath();
      c.moveTo(cx, cy - 16);
      c.lineTo(cx, cy + 16);
    } else if (idx % 4 === 1) {
      c.moveTo(cx - 24, cy - 28);
      c.lineTo(cx + 24, cy - 28);
      c.lineTo(cx, cy + 30);
      c.lineTo(cx - 24, cy - 28);
      c.moveTo(cx, cy - 28);
      c.lineTo(cx, cy + 30);
    } else if (idx % 4 === 2) {
      c.moveTo(cx, cy - 34);
      c.lineTo(cx, cy + 34);
      c.moveTo(cx - 24, cy - 12);
      c.lineTo(cx, cy - 32);
      c.lineTo(cx + 24, cy - 12);
      c.moveTo(cx - 20, cy + 10);
      c.lineTo(cx + 20, cy + 10);
    } else {
      c.moveTo(cx - 22, cy - 24);
      c.lineTo(cx + 22, cy + 24);
      c.moveTo(cx + 22, cy - 24);
      c.lineTo(cx - 22, cy + 24);
      c.moveTo(cx, cy - 36);
      c.lineTo(cx, cy + 36);
    }
    c.stroke();
  };

  eCtx.lineCap = 'round';
  eCtx.lineJoin = 'round';
  bCtx.lineCap = 'round';
  aCtx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const cy = 72 + i * 118;
    eCtx.strokeStyle = 'rgba(255,255,255,0.40)';
    eCtx.lineWidth = 18;
    drawGlyph(eCtx, i, cy);
    eCtx.strokeStyle = '#FFFFFF';
    eCtx.lineWidth = 7;
    drawGlyph(eCtx, i, cy);

    aCtx.strokeStyle = p.accentGlow;
    aCtx.lineWidth = 7;
    drawGlyph(aCtx, i, cy);

    bCtx.strokeStyle = '#202020';
    bCtx.lineWidth = 12;
    drawGlyph(bCtx, i, cy);
  }

  return {
    map: wrapTex(albedoC, THREE.SRGBColorSpace, 1, 1),
    emissive: wrapTex(emC, THREE.SRGBColorSpace, 1, 1),
    bump: wrapTex(bumpC, THREE.NoColorSpace, 1, 1),
  };
}

function buildWaterNormal(): THREE.CanvasTexture {
  const S = 512;
  const [c, ctx] = makeCanvas(S);
  const img = ctx.createImageData(S, S);
  const data = img.data;
  const height = new Float32Array(S * S);

  for (let y = 0; y < S; y++) {
    const v = (y / S) * Math.PI * 2;
    for (let x = 0; x < S; x++) {
      const u = (x / S) * Math.PI * 2;
      const w =
        Math.sin(u * 3 + v * 2) * 0.35 +
        Math.cos(u * 5 - v * 4) * 0.25 +
        Math.sin(v * 9 + u * 2) * 0.22 +
        Math.cos(u * 11 + v * 7) * 0.12;
      height[y * S + x] = w;
    }
  }

  const str = 2.4;
  for (let y = 0; y < S; y++) {
    const ym = (y - 1 + S) % S;
    const yp = (y + 1) % S;
    for (let x = 0; x < S; x++) {
      const xm = (x - 1 + S) % S;
      const xp = (x + 1) % S;
      const dx = (height[y * S + xp] - height[y * S + xm]) * str;
      const dy = (height[yp * S + x] - height[ym * S + x]) * str;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz) || 1;
      const idx = (y * S + x) * 4;
      data[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return wrapTex(c, THREE.NoColorSpace, 8, 8);
}

function buildPlanetMap(): THREE.CanvasTexture {
  const S = 512;
  const [c, ctx] = makeCanvas(S);
  const grad = ctx.createLinearGradient(0, 0, 0, S);
  grad.addColorStop(0, '#071429');
  grad.addColorStop(0.24, '#183C5A');
  grad.addColorStop(0.40, '#3C7691');
  grad.addColorStop(0.54, '#1B3854');
  grad.addColorStop(0.68, '#4F98AD');
  grad.addColorStop(0.84, '#122947');
  grad.addColorStop(1, '#060D1E');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  for (let i = 0; i < 18; i++) {
    const by = (i / 18) * S;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(170,228,242,0.12)' : 'rgba(6,12,28,0.18)';
    ctx.fillRect(0, by, S, 8 + (i % 3) * 7);
  }
  return wrapTex(c, THREE.SRGBColorSpace, 1, 1);
}

function buildPlanetRingMap(): THREE.CanvasTexture {
  const W = 256;
  const H = 16;
  const [c, ctx] = makeCanvas(W, H);
  ctx.clearRect(0, 0, W, H);
  const grad = ctx.createLinearGradient(0, 0, W, 0);
  grad.addColorStop(0.0, 'rgba(130,202,217,0)');
  grad.addColorStop(0.08, 'rgba(130,202,217,0.42)');
  grad.addColorStop(0.22, 'rgba(170,225,235,0.68)');
  grad.addColorStop(0.36, 'rgba(110,180,202,0.50)');
  grad.addColorStop(0.46, 'rgba(195,238,245,0.72)');
  // Cassini division gap
  grad.addColorStop(0.54, 'rgba(120,190,210,0.06)');
  grad.addColorStop(0.60, 'rgba(120,190,210,0.05)');
  grad.addColorStop(0.66, 'rgba(150,216,228,0.58)');
  grad.addColorStop(0.80, 'rgba(122,192,210,0.42)');
  grad.addColorStop(0.92, 'rgba(160,220,232,0.22)');
  grad.addColorStop(1.0, 'rgba(130,202,217,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Fine concentric ringlets
  for (let x = 0; x < W; x += 6) {
    const a = 0.06 + (hash2(x, 3, 9) * 0.14);
    ctx.fillStyle = x % 12 === 0 ? `rgba(220,248,255,${a})` : `rgba(30,65,90,${a})`;
    ctx.fillRect(x, 0, 2, H);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function createWorldTextures(worldId: WorldId): WorldTextureSet {
  const seed = worldId === 'dunes' ? 1 : worldId === 'sanctum' ? 2 : 3;
  const stone = buildStoneTextures(worldId, seed);
  const cornice = buildCorniceTextures(worldId);
  const crest = buildCrestTextures(worldId, seed);
  const rune = buildRuneTextures(worldId);
  const waterNormal = buildWaterNormal();
  const planetMap = buildPlanetMap();
  const planetRingMap = buildPlanetRingMap();

  return {
    stoneMap: stone.map,
    stoneBump: stone.bump,
    stoneRoughness: stone.roughness,
    corniceMap: cornice.map,
    corniceBump: cornice.bump,
    crestMap: crest.map,
    crestBump: crest.bump,
    runeMap: rune.map,
    runeEmissive: rune.emissive,
    runeBump: rune.bump,
    waterNormal,
    planetMap,
    planetRingMap,
    dispose: () => {
      stone.map.dispose();
      stone.bump.dispose();
      stone.roughness.dispose();
      cornice.map.dispose();
      cornice.bump.dispose();
      crest.map.dispose();
      crest.bump.dispose();
      rune.map.dispose();
      rune.emissive.dispose();
      rune.bump.dispose();
      waterNormal.dispose();
      planetMap.dispose();
      planetRingMap.dispose();
    },
  };
}

export function createSharedVfxTextures(): SharedVfxTextures {
  const S = 256;
  const [slashC, sCtx] = makeCanvas(S);
  sCtx.clearRect(0, 0, S, S);
  const cx = S * 0.42;
  const cy = S * 0.5;
  const rOuter = S * 0.44;
  const rInner = S * 0.25;

  const grad = sCtx.createRadialGradient(cx, cy, rInner * 0.85, cx, cy, rOuter * 1.05);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.35, 'rgba(255,245,210,0.42)');
  grad.addColorStop(0.72, 'rgba(255,255,255,1.0)');
  grad.addColorStop(0.92, 'rgba(255,230,170,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');

  sCtx.fillStyle = grad;
  sCtx.beginPath();
  sCtx.arc(cx, cy, rOuter, -Math.PI * 0.56, Math.PI * 0.56, false);
  sCtx.arc(cx - S * 0.09, cy, rInner, Math.PI * 0.52, -Math.PI * 0.52, true);
  sCtx.closePath();
  sCtx.fill();

  sCtx.strokeStyle = 'rgba(255,255,255,0.95)';
  sCtx.lineWidth = 6;
  sCtx.beginPath();
  sCtx.arc(cx, cy, rOuter - 5, -Math.PI * 0.48, Math.PI * 0.48, false);
  sCtx.stroke();

  const slashMap = new THREE.CanvasTexture(slashC);
  slashMap.colorSpace = THREE.SRGBColorSpace;
  slashMap.needsUpdate = true;

  const [glowC, gCtx] = makeCanvas(128);
  const gGrad = gCtx.createRadialGradient(64, 64, 2, 64, 64, 62);
  gGrad.addColorStop(0, 'rgba(255,255,255,1)');
  gGrad.addColorStop(0.28, 'rgba(255,250,235,0.68)');
  gGrad.addColorStop(0.65, 'rgba(255,220,170,0.16)');
  gGrad.addColorStop(1, 'rgba(255,255,255,0)');
  gCtx.fillStyle = gGrad;
  gCtx.fillRect(0, 0, 128, 128);

  const glowMap = new THREE.CanvasTexture(glowC);
  glowMap.colorSpace = THREE.SRGBColorSpace;
  glowMap.needsUpdate = true;

  return {
    slashMap,
    glowMap,
    dispose: () => {
      slashMap.dispose();
      glowMap.dispose();
    },
  };
}
