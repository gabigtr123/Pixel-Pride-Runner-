import { GROUND_Y } from '../constants';
import type { RenderViewport } from '../types';

/**
 * Procedural 4-Plane LEGO-like Toy Brick Backdrop Renderer ("Plastic Mode").
 * Draws glossy molded ABS plastic bricks with cylindrical top studs, crisp dark seams,
 * and specular highlights across all 4 parallax depths (0.03x, 0.08x, 0.24x, 0.52x).
 */

function drawStudRow(
  ctx: CanvasRenderingContext2D,
  x: number,
  topY: number,
  width: number,
  baseColor: string,
  highlightColor: string,
  shadowColor: string,
  step = 8,
  studW = 5,
  studH = 2,
): void {
  const pad = Math.max(1, Math.floor((step - studW) * 0.5));
  for (let sx = x + pad; sx + studW <= x + width - 1; sx += step) {
    ctx.fillStyle = shadowColor;
    ctx.fillRect(sx - 1, topY - studH, studW + 2, studH + 1);
    ctx.fillStyle = baseColor;
    ctx.fillRect(sx, topY - studH, studW, studH);
    ctx.fillStyle = highlightColor;
    ctx.fillRect(sx, topY - studH, Math.max(2, studW - 2), 1);
  }
}

export function drawGlossyBrickRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  body: string,
  highlight: string,
  shadow: string,
  withStuds = true,
  studStep = 8,
): void {
  if (w <= 0 || h <= 0) return;
  if (withStuds) {
    drawStudRow(ctx, x, y, w, body, highlight, shadow, studStep);
  }
  ctx.fillStyle = shadow;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = body;
  ctx.fillRect(x + 1, y + 1, Math.max(0, w - 2), Math.max(0, h - 2));
  // Glossy top-left ABS specular highlight
  if (w > 4 && h > 3) {
    ctx.fillStyle = highlight;
    ctx.fillRect(x + 1, y + 1, Math.max(1, w - 3), 1);
    ctx.fillRect(x + 1, y + 1, 1, Math.max(1, Math.min(4, h - 3)));
  }
  // Molded bottom seam shadow
  if (w > 4 && h > 4) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.fillRect(x + 2, y + h - 2, Math.max(1, w - 3), 1);
  }
}

export function drawPlasticCelestial(
  ctx: CanvasRenderingContext2D,
  view: RenderViewport,
  top: number,
  effectiveNight: number,
  alpha: number,
): void {
  if (alpha <= 0.005) return;
  const cx = Math.round(view.cameraX + view.width * (view.mode === 'portrait' ? 0.78 : 0.72));
  const cy = Math.round(Math.max(top + 62, GROUND_Y - 144));

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.imageSmoothingEnabled = false;

  if (effectiveNight > 0.52) {
    // Glowing pale-blue/cream brick-built Moon with raised top studs
    const halo = ctx.createRadialGradient(cx, cy, 8, cx, cy, 34);
    halo.addColorStop(0, 'rgba(220, 240, 255, 0.26)');
    halo.addColorStop(1, 'rgba(220, 240, 255, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(cx - 34, cy - 34, 68, 68);

    drawGlossyBrickRect(ctx, cx - 10, cy - 12, 20, 8, '#EEF6FF', '#FFFFFF', '#5A76A8', true, 6);
    drawGlossyBrickRect(ctx, cx - 14, cy - 4, 28, 8, '#E4F0FF', '#FFFFFF', '#5A76A8', false);
    drawGlossyBrickRect(ctx, cx - 10, cy + 4, 20, 8, '#D0E2F8', '#FFFFFF', '#5A76A8', false);
    // Stud crater dots
    ctx.fillStyle = '#B0C8E8';
    ctx.fillRect(cx - 6, cy - 1, 4, 3);
    ctx.fillRect(cx + 3, cy + 3, 4, 3);
  } else {
    // Iconic sunshine-yellow stacked LEGO brick Sun with glossy shine
    const halo = ctx.createRadialGradient(cx, cy, 10, cx, cy, 46);
    halo.addColorStop(0, 'rgba(255, 224, 64, 0.34)');
    halo.addColorStop(0.5, 'rgba(255, 214, 24, 0.12)');
    halo.addColorStop(1, 'rgba(255, 214, 24, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(cx - 46, cy - 46, 92, 92);

    drawGlossyBrickRect(ctx, cx - 8, cy - 14, 16, 7, '#FFD618', '#FFF8B8', '#B87608', true, 7);
    drawGlossyBrickRect(ctx, cx - 14, cy - 7, 28, 8, '#FFD618', '#FFF8B8', '#B87608', false);
    drawGlossyBrickRect(ctx, cx - 14, cy + 1, 28, 8, '#F6BE10', '#FFF098', '#B87608', false);
    drawGlossyBrickRect(ctx, cx - 8, cy + 9, 16, 6, '#EEAA0C', '#FFE678', '#9E6206', false);
    // Glossy angled toy sheen
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.fillRect(cx - 10, cy - 5, 5, 2);
    ctx.fillRect(cx - 10, cy - 3, 2, 3);
  }
  ctx.restore();
}

export function drawPlasticClouds(
  ctx: CanvasRenderingContext2D,
  smoothScroll: number,
  smoothElapsed: number,
  left: number,
  right: number,
  top: number,
  effectiveNight: number,
  alpha: number,
): void {
  if (alpha <= 0.005) return;
  const scroll = smoothScroll * 0.03 + smoothElapsed * 3.8;
  const span = 168;
  const first = Math.floor((left + scroll) / span) - 1;
  const last = Math.ceil((right + scroll) / span) + 1;
  const body = effectiveNight > 0.5 ? '#A8BCE0' : '#FFFFFF';
  const hi = effectiveNight > 0.5 ? '#DCE8FF' : '#FFFFFF';
  const sh = effectiveNight > 0.5 ? '#5E72A0' : '#B4CCE8';

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha * (effectiveNight > 0.5 ? 0.55 : 0.94)));
  ctx.imageSmoothingEnabled = false;

  for (let i = first; i <= last; i++) {
    const cx = Math.round(i * span - scroll + 20);
    const cy = Math.round(Math.max(top + 38, GROUND_Y - 154 + ((Math.abs(i * 37) % 3) * 14)));
    // Stacked white interlocking LEGO-brick cloud
    drawGlossyBrickRect(ctx, cx + 10, cy - 8, 24, 8, body, hi, sh, true, 8);
    drawGlossyBrickRect(ctx, cx, cy, 48, 9, body, hi, sh, true, 8);
    // Secondary smaller puff brick nearby
    const cx2 = cx + 82;
    const cy2 = cy + 16;
    drawGlossyBrickRect(ctx, cx2 + 6, cy2 - 6, 16, 6, body, hi, sh, true, 8);
    drawGlossyBrickRect(ctx, cx2, cy2, 32, 8, body, hi, sh, true, 8);
  }
  ctx.restore();
}

const PLASTIC_MOUNTAIN_COURSES: ReadonlyArray<
  readonly [number, number, number, string, string, string]
> = [
  [0, 14, 108, '#2C6CC4', '#6CA6F4', '#1A4484'],
  [12, 14, 84, '#367AD4', '#78B4FF', '#1E4E94'],
  [24, 14, 60, '#448AE4', '#8AC2FF', '#245AA6'],
  [34, 12, 40, '#62A4F0', '#B0D8FF', '#306CB8'],
  [42, 10, 24, '#F4F8FF', '#FFFFFF', '#98B4D8'], // Snow-cap white brick peak
];

export function drawPlasticFarLayer(
  ctx: CanvasRenderingContext2D,
  smoothScroll: number,
  left: number,
  right: number,
  alpha: number,
): void {
  if (alpha <= 0.005) return;
  const scroll = smoothScroll * 0.08;
  const span = 220;
  const first = Math.floor((left + scroll) / span) - 1;
  const last = Math.ceil((right + scroll) / span) + 1;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.imageSmoothingEnabled = false;

  for (let i = first; i <= last; i++) {
    const bx = Math.round(i * span - scroll);
    const baseY = GROUND_Y - 10;

    // Stepped chunky blue/teal brick mountain pyramid (built from interlocking horizontal brick courses)
    const mX = bx + 8;
    let curY = baseY;
    for (let c = 0; c < PLASTIC_MOUNTAIN_COURSES.length; c++) {
      const [ox, h, w, col, hi, sh] = PLASTIC_MOUNTAIN_COURSES[c];
      curY -= h;
      drawGlossyBrickRect(ctx, mX + ox, curY, w, h, col, hi, sh, true, 8);
    }

    // Distant colorful Toy Brick Castle silhouette on the right half of tile
    const cX = bx + 130;
    // Main cream/tan castle wall
    drawGlossyBrickRect(ctx, cX + 10, baseY - 38, 48, 38, '#E6D4A8', '#FFF4D8', '#968258', false);
    // Left & right royal-blue towers with red pointed brick roofs
    drawGlossyBrickRect(ctx, cX, baseY - 54, 18, 54, '#2468D4', '#6CA8FF', '#143C84', true, 6);
    drawGlossyBrickRect(ctx, cX + 2, baseY - 64, 14, 10, '#E02828', '#FF7870', '#8C1414', true, 6);
    drawGlossyBrickRect(ctx, cX + 5, baseY - 70, 8, 6, '#FFD618', '#FFF6A8', '#9C6C08', true, 6);

    drawGlossyBrickRect(ctx, cX + 50, baseY - 50, 18, 50, '#2468D4', '#6CA8FF', '#143C84', true, 6);
    drawGlossyBrickRect(ctx, cX + 52, baseY - 60, 14, 10, '#E02828', '#FF7870', '#8C1414', true, 6);

    // Arched dark castle gate
    ctx.fillStyle = '#1E2C4A';
    ctx.fillRect(cX + 28, baseY - 18, 12, 18);
    ctx.fillStyle = '#FFD618';
    ctx.fillRect(cX + 30, baseY - 30, 8, 6);
  }
  ctx.restore();
}

export function drawPlasticMidLayer(
  ctx: CanvasRenderingContext2D,
  smoothScroll: number,
  left: number,
  right: number,
  alpha: number,
): void {
  if (alpha <= 0.005) return;
  const scroll = smoothScroll * 0.24;
  const span = 210;
  const first = Math.floor((left + scroll) / span) - 1;
  const last = Math.ceil((right + scroll) / span) + 1;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.imageSmoothingEnabled = false;

  for (let i = first; i <= last; i++) {
    const bx = Math.round(i * span - scroll);
    const baseY = GROUND_Y + 2;
    const alt = Math.abs(i) % 2 === 0;

    // 1. Classic stepped brick-built green hills
    drawGlossyBrickRect(ctx, bx + 4, baseY - 22, 72, 22, '#22A844', '#6CE684', '#126428', true, 8);
    drawGlossyBrickRect(ctx, bx + 16, baseY - 32, 48, 10, '#2CC050', '#84F498', '#16742E', true, 8);

    // 2. Iconic LEGO-style stepped brick evergreen tree
    const tx = bx + 28;
    drawGlossyBrickRect(ctx, tx + 8, baseY - 40, 8, 12, '#8C4C20', '#C47C44', '#4E2810', false);
    drawGlossyBrickRect(ctx, tx, baseY - 48, 24, 8, '#1A983C', '#5CE07C', '#0E5822', true, 6);
    drawGlossyBrickRect(ctx, tx + 3, baseY - 56, 18, 8, '#22B248', '#74F090', '#126828', true, 6);
    drawGlossyBrickRect(ctx, tx + 6, baseY - 63, 12, 7, '#34CA58', '#90FFA8', '#187830', true, 6);
    drawGlossyBrickRect(ctx, tx + 9, baseY - 69, 6, 6, '#4CE06C', '#B4FFC4', '#1E8838', true, 6);

    // 3. Cheerful Toy Brick Cottage / Viaduct
    const hx = bx + 86;
    const wallCol = alt ? '#FFD418' : '#F4F6FA';
    const wallHi = alt ? '#FFF8B0' : '#FFFFFF';
    const wallSh = alt ? '#B07C08' : '#A4B4CC';
    const roofCol = alt ? '#E02828' : '#1E70E0';
    const roofHi = alt ? '#FF7870' : '#70B4FF';
    const roofSh = alt ? '#8C1414' : '#104290';

    // House brick walls
    drawGlossyBrickRect(ctx, hx, baseY - 28, 48, 28, wallCol, wallHi, wallSh, false);
    // Stepped pitched LEGO slope roof
    drawGlossyBrickRect(ctx, hx - 4, baseY - 36, 56, 8, roofCol, roofHi, roofSh, true, 8);
    drawGlossyBrickRect(ctx, hx + 4, baseY - 44, 40, 8, roofCol, roofHi, roofSh, true, 8);
    drawGlossyBrickRect(ctx, hx + 12, baseY - 51, 24, 7, roofCol, roofHi, roofSh, true, 8);
    // Blue brick door & glowing cyan/yellow windows
    drawGlossyBrickRect(ctx, hx + 8, baseY - 18, 12, 18, '#1E6CE0', '#70B0FF', '#103C84', false);
    drawGlossyBrickRect(ctx, hx + 26, baseY - 20, 14, 11, '#58DCFF', '#E4FFFF', '#186898', false);
    // Chimney brick
    drawGlossyBrickRect(ctx, hx + 34, baseY - 58, 8, 14, '#E02828', '#FF7C74', '#8A1414', true, 6);

    // 4. Open Primary-Color Brick Viaduct Arch connecting right side
    const vx = bx + 148;
    drawGlossyBrickRect(ctx, vx, baseY - 30, 14, 30, '#E87818', '#FFB868', '#984408', false);
    drawGlossyBrickRect(ctx, vx + 38, baseY - 30, 14, 30, '#E87818', '#FFB868', '#984408', false);
    drawGlossyBrickRect(ctx, vx - 2, baseY - 38, 56, 8, '#FFD618', '#FFF6A8', '#A47208', true, 8);
  }
  ctx.restore();
}

export function drawPlasticNearLayer(
  ctx: CanvasRenderingContext2D,
  smoothScroll: number,
  left: number,
  right: number,
  effectiveNight: number,
  alpha: number,
): void {
  if (alpha <= 0.005) return;
  const scroll = smoothScroll * 0.52;
  const span = 160;
  const first = Math.floor((left + scroll) / span) - 1;
  const last = Math.ceil((right + scroll) / span) + 1;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.imageSmoothingEnabled = false;

  for (let i = first; i <= last; i++) {
    const bx = Math.round(i * span - scroll);
    const baseY = GROUND_Y + 2;

    // 1. Bright studded green brick bush + colorful brick flowers
    drawGlossyBrickRect(ctx, bx + 8, baseY - 11, 32, 11, '#24B444', '#74F48C', '#126824', true, 8);
    drawGlossyBrickRect(ctx, bx + 14, baseY - 18, 20, 7, '#38D058', '#94FFA8', '#1A7C2E', true, 8);
    // Tiny LEGO 1x1 round flower studs
    const flowerCol = Math.abs(i) % 2 === 0 ? '#FF4878' : '#FFD618';
    ctx.fillStyle = '#188832';
    ctx.fillRect(bx + 48, baseY - 8, 2, 8);
    drawGlossyBrickRect(ctx, bx + 45, baseY - 13, 8, 5, flowerCol, '#FFFFFF', '#981838', true, 6);

    // 2. Crisp white & red studded brick fence
    drawGlossyBrickRect(ctx, bx + 64, baseY - 14, 6, 14, '#FFFFFF', '#FFFFFF', '#9CB0C8', true, 6);
    drawGlossyBrickRect(ctx, bx + 92, baseY - 14, 6, 14, '#FFFFFF', '#FFFFFF', '#9CB0C8', true, 6);
    drawGlossyBrickRect(ctx, bx + 66, baseY - 11, 30, 4, '#E02828', '#FF8078', '#8C1414', false);
    drawGlossyBrickRect(ctx, bx + 66, baseY - 5, 30, 4, '#FFFFFF', '#FFFFFF', '#9CB0C8', false);

    // 3. Classic yellow/black toy brick streetlamp
    const lx = bx + 124;
    drawGlossyBrickRect(ctx, lx - 3, baseY - 7, 10, 7, '#343C54', '#6C7898', '#141828', false);
    drawGlossyBrickRect(ctx, lx, baseY - 34, 4, 27, '#2A3248', '#647090', '#121624', false);
    const lampCol = effectiveNight > 0.35 ? '#FFF488' : '#FFE448';
    drawGlossyBrickRect(ctx, lx - 3, baseY - 41, 10, 7, lampCol, '#FFFFFF', '#B07808', true, 6);
    if (effectiveNight > 0.35) {
      ctx.fillStyle = 'rgba(255, 240, 120, 0.28)';
      ctx.fillRect(lx - 7, baseY - 44, 18, 14);
    }
  }
  ctx.restore();
}
