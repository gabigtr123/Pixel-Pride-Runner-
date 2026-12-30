import { GROUND_Y } from "../constants";
import {
  BOSS_AUTOMATON_PALETTE,
  BOSS_AUTOMATON_SPRITE,
  BOSS_BEETLE_PALETTE,
  BOSS_BEETLE_SPRITE,
  BOSS_DRONE_PALETTE,
  BOSS_DRONE_SPRITE,
  BOSS_GOLEM_PALETTE,
  BOSS_GOLEM_SPRITE,
  BOSS_KRAKEN_PALETTE,
  BOSS_KRAKEN_SPRITE,
  BOSS_KRAMPUS_PALETTE,
  BOSS_KRAMPUS_SPRITE,
  BOSS_OMEGA_PALETTE,
  BOSS_OMEGA_SPRITE,
  BOSS_WYRM_PALETTE,
  BOSS_WYRM_SPRITE,
  COIN_FRAMES,
  COIN_PALETTE,
  DOUBLE_STAR_PALETTE,
  DOUBLE_STAR_SPRITE,
  drawPixelGrid,
  GIFT_PALETTE,
  GIFT_SPRITE,
  HEART_PALETTE,
  HEART_SPRITE,
  HOPPER_CROUCH,
  HOPPER_IDLE,
  HOPPER_PALETTE,
  MAGNET_PALETTE,
  MAGNET_SPRITE,
  SHIELD_PALETTE,
  SHIELD_SPRITE,
  SLOWMO_PALETTE,
  SLOWMO_SPRITE,
  SPIKE_PALETTE,
  SPIKE_SPRITE,
  STAR_COIN_PALETTE,
  STAR_COIN_SPRITE,
  SWOOPER_DOWN,
  SWOOPER_PALETTE,
  SWOOPER_UP,
  TURBO_DASH_PALETTE,
  TURBO_DASH_SPRITE,
  XMAS_HOPPER_CROUCH,
  XMAS_HOPPER_IDLE,
  XMAS_HOPPER_PALETTE,
  XMAS_SPIKE_PALETTE,
  XMAS_SPIKE_SPRITE,
  XMAS_SWOOPER_DOWN,
  XMAS_SWOOPER_PALETTE,
  XMAS_SWOOPER_UP,
  type PixelGrid,
} from "../sprites";
import type { BiomePalette, BossKind, GameState, RenderViewport } from "../types";
import {
  type ActiveWeather,
  drawSteppedBrassGear,
  PLASTIC_BRICK_COLORS,
} from "./worldTerrainRenderer";

const PLATFORM_LIGHT_PALETTE = ['#FF3848', '#FFE05C', '#58E8FF', '#48F088'] as const;

const NEON_SPIKE_PALETTE: Record<string, string> = {
  K: '#0A051E',
  M: '#78FFFF',
  m: '#00C8F0',
  d: '#4C1896',
  R: '#FF2E97',
};

const NEON_HOPPER_PALETTE: Record<string, string> = {
  K: '#0A051E',
  G: '#00F5FF',
  g: '#0088C8',
  L: '#B8FFFF',
  W: '#FFFFFF',
  R: '#FF2E97',
  Y: '#FFE848',
};

const NEON_SWOOPER_PALETTE: Record<string, string> = {
  K: '#0A051E',
  P: '#C838FF',
  p: '#5C14A8',
  L: '#FF6CE6',
  E: '#00F5FF',
  R: '#FF2E97',
};

const PLASTIC_HOPPER_PALETTE: Record<string, string> = {
  K: '#122218',
  G: '#28C848',
  g: '#14842E',
  L: '#B4FFC4',
  W: '#FFFFFF',
  R: '#E82828',
  Y: '#FFD618',
};

const PLASTIC_SWOOPER_PALETTE: Record<string, string> = {
  K: '#1A1032',
  P: '#8C38E8',
  p: '#521898',
  L: '#E4B8FF',
  E: '#FFD618',
  R: '#FF4878',
};

function drawPlasticStudPlate(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  body: string,
  hi: string,
  sh: string,
): void {
  // Raised cylindrical plastic studs along top surface every 8px
  for (let sx = x + 2; sx + 5 <= x + w - 1; sx += 8) {
    ctx.fillStyle = sh;
    ctx.fillRect(sx - 1, y - 3, 6, 3);
    ctx.fillStyle = body;
    ctx.fillRect(sx, y - 2, 4, 2);
    ctx.fillStyle = hi;
    ctx.fillRect(sx, y - 2, 2, 1);
  }
  // Glossy molded brick shell
  ctx.fillStyle = sh;
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = body;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = hi;
  ctx.fillRect(x, y, Math.max(1, w - 1), 2);
  ctx.fillRect(x, y, 1, Math.max(1, h - 1));
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.fillRect(x, y + h - 2, w, 2);
  // Subtle vertical brick joints for multi-brick plates
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  for (let jx = x + 16; jx < x + w - 4; jx += 16) {
    ctx.fillRect(jx, y + 1, 1, Math.max(1, h - 2));
  }
}

function drawPlatforms(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  biome: BiomePalette,
  activeWeather: ActiveWeather = null,
  christmasTheme = false,
  neonTheme = false,
  plasticTheme = false,
): void {
  const isWet = activeWeather === 'rain' || activeWeather === 'storm';
  const isSnow = activeWeather === 'snow' || christmasTheme;
  const blinkPhase = Math.floor(state.elapsed * 4);

  for (let i = 0; i < state.platforms.length; i++) {
    const plat = state.platforms[i];
    const kind = plat.kind ?? 'solid';
    const shakeX =
      plat.crumbling && !plat.collapsed
        ? Math.round(Math.sin(state.elapsed * 58 + plat.id) * 1.6)
        : 0;
    const x = Math.round(plat.x) + shakeX;
    const y = Math.round(plat.y);

    if (kind === 'spring') {
      const bounceLift = plat.springAnimTimer && plat.springAnimTimer > 0
        ? Math.round(Math.sin((plat.springAnimTimer / 0.35) * Math.PI) * 5)
        : 0;
      const padY = y - bounceLift;

      if (plasticTheme) {
        drawPlasticStudPlate(ctx, x, y + 4, plat.width, plat.height - 4, '#1E6CE0', '#74B8FF', '#103C88');
        ctx.fillStyle = '#F2F5FA';
        ctx.fillRect(x + 9, padY + 4, 4, y + 4 - (padY + 4) + 1);
        ctx.fillRect(x + plat.width - 13, padY + 4, 4, y + 4 - (padY + 4) + 1);
        drawPlasticStudPlate(ctx, x + 2, padY, plat.width - 4, 5, '#E02828', '#FF8880', '#8C1414');
        ctx.fillStyle = '#FFD618';
        for (let sx = x + 6; sx < x + plat.width - 8; sx += 10) {
          ctx.fillRect(sx, padY + 1, 4, 3);
        }
        continue;
      }

      // Base deck
      ctx.fillStyle = '#121526';
      ctx.fillRect(x - 1, y + 3, plat.width + 2, plat.height - 2);
      ctx.fillStyle = '#4A5674';
      ctx.fillRect(x, y + 4, plat.width, plat.height - 4);
      ctx.fillStyle = '#7E8EB0';
      ctx.fillRect(x + 2, y + 5, plat.width - 4, 2);

      // Coiled spring struts underneath bumper
      ctx.fillStyle = '#D8E4F8';
      ctx.fillRect(x + 10, padY + 4, 3, y + 4 - (padY + 4) + 1);
      ctx.fillRect(x + plat.width - 13, padY + 4, 3, y + 4 - (padY + 4) + 1);

      // Top crimson + gold striped bounce bumper
      ctx.fillStyle = '#121526';
      ctx.fillRect(x + 1, padY - 1, plat.width - 2, 6);
      ctx.fillStyle = '#FF4868';
      ctx.fillRect(x + 2, padY, plat.width - 4, 4);
      ctx.fillStyle = '#FFE05C';
      for (let sx = x + 6; sx < x + plat.width - 8; sx += 10) {
        ctx.fillRect(sx, padY, 4, 4);
      }
      // Bright highlight edge
      ctx.fillStyle = '#FFF6C8';
      ctx.fillRect(x + 4, padY, plat.width - 8, 1);
      continue;
    }

    if (kind === 'crumbling') {
      if (plasticTheme) {
        // Loose amber/tan plastic bricks that shake apart into loose studs!
        drawPlasticStudPlate(
          ctx,
          x,
          y,
          plat.width,
          plat.height,
          plat.crumbling ? '#FF9828' : '#E89834',
          '#FFE098',
          '#8C4A10',
        );
        ctx.fillStyle = '#582808';
        for (let cx = x + 12; cx < x + plat.width - 6; cx += 16) {
          ctx.fillRect(cx, y, 2, plat.height);
        }
        continue;
      }
      // Cracked ancient sandstone platform (trembles when stepped on before breaking apart)
      ctx.fillStyle = '#121526';
      ctx.fillRect(x - 1, y - 1, plat.width + 2, plat.height + 2);
      ctx.fillStyle = plat.crumbling ? '#F0B870' : '#D8B078';
      ctx.fillRect(x, y, plat.width, 3);
      ctx.fillStyle = '#9E7246';
      ctx.fillRect(x, y + 3, plat.width, plat.height - 3);
      ctx.fillStyle = '#3E2818';
      for (let cx = x + 10; cx < x + plat.width - 8; cx += 18) {
        ctx.fillRect(cx, y + 1, 2, 4);
        ctx.fillRect(cx + 2, y + 4, 2, 4);
        ctx.fillRect(cx - 1, y + 7, 2, 3);
      }
      ctx.fillStyle = '#E8C890';
      for (let bx = x + 4; bx < x + plat.width - 6; bx += 18) {
        ctx.fillRect(bx, y + 4, 3, 2);
      }
      continue;
    }

    if (kind === 'moving') {
      const amp = Math.round(plat.patrolAmp ?? 18);
      if (plat.patrolAxis === 'y' && typeof plat.originY === 'number') {
        const guideX = x + Math.round(plat.width * 0.5);
        const topG = Math.round(plat.originY - amp);
        ctx.fillStyle = plasticTheme ? 'rgba(255, 214, 24, 0.45)' : 'rgba(120, 240, 255, 0.28)';
        for (let gy = topG; gy <= Math.round(plat.originY + amp); gy += 5) {
          ctx.fillRect(guideX, gy, 2, 3);
        }
      } else {
        ctx.fillStyle = plasticTheme ? 'rgba(255, 214, 24, 0.4)' : 'rgba(120, 240, 255, 0.25)';
        ctx.fillRect(x - 6, y + Math.round(plat.height * 0.5), plat.width + 12, 1);
      }

      if (plasticTheme) {
        drawPlasticStudPlate(ctx, x, y, plat.width, plat.height, '#F4F6FA', '#FFFFFF', '#5A6E8C');
        ctx.fillStyle = '#1E70E0';
        ctx.fillRect(x + 2, y + 3, plat.width - 4, 3);
        ctx.fillStyle = '#FFD618';
        ctx.fillRect(x + 2, y + 2, 4, 4);
        ctx.fillRect(x + plat.width - 6, y + 2, 4, 4);
        continue;
      }

      ctx.fillStyle = '#121526';
      ctx.fillRect(x - 1, y - 1, plat.width + 2, plat.height + 2);
      ctx.fillStyle = '#2B3A68';
      ctx.fillRect(x, y, plat.width, plat.height);
      ctx.fillStyle = '#58F0FF';
      ctx.fillRect(x + 2, y, plat.width - 4, 2);
      ctx.fillStyle = '#E4FFFF';
      ctx.fillRect(x + 6, y, plat.width - 12, 1);
      const corePulse = blinkPhase % 2 === 0;
      ctx.fillStyle = corePulse ? '#FFE05C' : '#58F0FF';
      ctx.fillRect(x + Math.round(plat.width * 0.5) - 6, y + 4, 12, 3);
      ctx.fillStyle = '#FFE05C';
      ctx.fillRect(x + 1, y + 3, 2, 4);
      ctx.fillRect(x + 3, y + 4, 2, 2);
      ctx.fillRect(x + plat.width - 3, y + 3, 2, 4);
      ctx.fillRect(x + plat.width - 5, y + 4, 2, 2);
      continue;
    }

    if (kind === 'zipRail') {
      const h = Math.max(5, plat.height);
      if (plasticTheme) {
        drawPlasticStudPlate(ctx, x, y, plat.width, h, '#FFD618', '#FFF8B8', '#A47208');
        ctx.fillStyle = '#E02828';
        ctx.fillRect(x - 1, y - 1, 5, h + 2);
        ctx.fillRect(x + plat.width - 4, y - 1, 5, h + 2);
        const dashShift = Math.floor(state.elapsed * 48) % 14;
        ctx.fillStyle = '#FFFFFF';
        for (let rx = x + 4 + dashShift; rx < x + plat.width - 6; rx += 14) {
          ctx.fillRect(rx, y + 1, Math.min(5, x + plat.width - 4 - rx), 2);
        }
        continue;
      }
      ctx.fillStyle = '#121324';
      ctx.fillRect(x - 2, y - 1, plat.width + 4, h + 2);
      ctx.fillStyle = '#C88834';
      ctx.fillRect(x - 1, y - 1, 5, h + 2);
      ctx.fillRect(x + plat.width - 4, y - 1, 5, h + 2);
      ctx.fillStyle = '#FFF098';
      ctx.fillRect(x, y, 2, h);
      ctx.fillRect(x + plat.width - 3, y, 2, h);
      ctx.fillStyle = '#5C3A24';
      ctx.fillRect(x + 4, y + 2, plat.width - 8, Math.max(2, h - 2));
      ctx.fillStyle = '#FFE05C';
      ctx.fillRect(x + 4, y, plat.width - 8, 2);
      const dashShift = Math.floor(state.elapsed * 48) % 14;
      ctx.fillStyle = '#78F8FF';
      for (let rx = x + 4 + dashShift; rx < x + plat.width - 6; rx += 14) {
        ctx.fillRect(rx, y, Math.min(6, x + plat.width - 4 - rx), 2);
      }
      continue;
    }

    // Solid platform!
    if (plasticTheme) {
      const [body, hi, sh] = PLASTIC_BRICK_COLORS[Math.abs(plat.id) % 4];
      drawPlasticStudPlate(ctx, x, y, plat.width, plat.height, body, hi, sh);
      continue;
    }

    // Solid platform (original masonry + weather details)
    ctx.fillStyle = '#121526';
    ctx.fillRect(x - 1, y - 1, plat.width + 2, plat.height + 2);
    ctx.fillStyle = isSnow ? '#F4FAFF' : biome.grassTop;
    ctx.fillRect(x, y, plat.width, 3);
    if (christmasTheme) {
      for (let bx = x, stripe = 0; bx < x + plat.width; bx += 8, stripe++) {
        ctx.fillStyle = stripe % 2 === 0 ? '#C82838' : '#FFFDF5';
        ctx.fillRect(bx, y + 3, Math.min(8, x + plat.width - bx), plat.height - 3);
      }
      for (let lx = x + 6, li = 0; lx < x + plat.width - 4; lx += 12, li++) {
        ctx.fillStyle = PLATFORM_LIGHT_PALETTE[(blinkPhase + li + plat.id) % PLATFORM_LIGHT_PALETTE.length];
        ctx.fillRect(lx, y + plat.height + 1, 2, 2);
      }
    } else if (neonTheme) {
      ctx.fillStyle = '#B8FFFF';
      ctx.fillRect(x + 2, y, Math.max(2, plat.width - 4), 1);
      ctx.fillStyle = '#12082A';
      ctx.fillRect(x, y + 3, plat.width, plat.height - 3);
      ctx.fillStyle = '#FF2E97';
      ctx.fillRect(x, y + 3, 2, plat.height - 3);
      ctx.fillRect(x + plat.width - 2, y + 3, 2, plat.height - 3);
      ctx.fillStyle = '#8C2BFF';
      for (let bx = x + 6; bx < x + plat.width - 6; bx += 12) {
        ctx.fillRect(bx, y + 5, 6, 2);
      }
      for (let lx = x + 6, li = 0; lx < x + plat.width - 4; lx += 14, li++) {
        ctx.fillStyle = (blinkPhase + li + plat.id) % 2 === 0 ? '#00F5FF' : '#FF2E97';
        ctx.fillRect(lx, y + plat.height, 4, 1);
      }
    } else {
      ctx.fillStyle = biome.dirtMain;
      ctx.fillRect(x, y + 3, plat.width, plat.height - 3);
      ctx.fillStyle = biome.dirtDark;
      for (let bx = x + 8; bx < x + plat.width; bx += 16) {
        ctx.fillRect(bx, y + 3, 2, plat.height - 3);
      }
      ctx.fillStyle = biome.dirtAccent;
      for (let bx = x + 2; bx < x + plat.width - 4; bx += 16) {
        ctx.fillRect(bx, y + 4, 4, 2);
      }

      if (isWet) {
        ctx.fillStyle = 'rgba(110, 212, 255, 0.72)';
        ctx.fillRect(x + 2, y, plat.width - 4, 2);
        for (let dx = x + 8, dIdx = 0; dx < x + plat.width - 6; dx += 18, dIdx++) {
          const dropY = Math.floor((state.elapsed * 32 + dIdx * 9 + plat.id * 5) % 18);
          ctx.fillStyle = 'rgba(92, 194, 250, 0.75)';
          ctx.fillRect(dx, y + plat.height + 1, 1, Math.min(4, dropY));
          if (dropY > 4) {
            ctx.fillStyle = '#D8F6FF';
            ctx.fillRect(dx, y + plat.height + dropY, 1, 2);
          }
        }
      } else if (isSnow) {
        ctx.fillStyle = '#D8F4FF';
        for (let ix = x + 6; ix < x + plat.width - 6; ix += 14) {
          ctx.fillRect(ix, y + plat.height + 1, 2, 3);
          ctx.fillRect(ix, y + plat.height + 4, 1, 2);
        }
      }
    }
  }
}

function drawPlasticGoldStud(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  spinFrame: number,
  isJewel = false,
): void {
  // Iconic LEGO 1x1 shiny round gold stud (or translucent cyan/gold jewel stud for Star Coins!)
  const w = spinFrame === 2 ? 6 : spinFrame === 1 || spinFrame === 3 ? 8 : 10;
  const h = isJewel ? 12 : 10;
  const ox = x + Math.floor((10 - w) * 0.5);
  const rimDark = isJewel ? '#106498' : '#8C5808';
  const body = isJewel ? '#48E8FF' : '#FFD618';
  const hi = isJewel ? '#E4FFFF' : '#FFF8B8';
  const mid = isJewel ? '#18A8E0' : '#E8A410';

  ctx.fillStyle = rimDark;
  ctx.fillRect(ox, y + 1, w, h - 2);
  ctx.fillRect(ox + 1, y, Math.max(2, w - 2), h);
  ctx.fillStyle = body;
  ctx.fillRect(ox + 1, y + 1, Math.max(2, w - 2), h - 2);
  // Inner cylindrical stud boss ring
  if (w >= 8) {
    ctx.fillStyle = mid;
    ctx.fillRect(ox + 2, y + 2, w - 4, h - 4);
    ctx.fillStyle = body;
    ctx.fillRect(ox + 3, y + 3, Math.max(2, w - 6), Math.max(2, h - 6));
  }
  // Glossy white plastic specular glint
  ctx.fillStyle = hi;
  ctx.fillRect(ox + 2, y + 1, Math.max(2, w - 5), 1);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(ox + 2, y + 2, 2, 2);
}

function drawPickups(ctx: CanvasRenderingContext2D, state: GameState, plasticTheme = false): void {
  const spinFrame = Math.floor(state.elapsed * 9) % COIN_FRAMES.length;
  for (let i = 0; i < state.pickups.length; i++) {
    const item = state.pickups[i];
    const bob = Math.round(Math.sin(item.bobOffset) * 2.5);
    const x = Math.round(item.x);
    const y = Math.round(item.y + bob);

    if (item.kind === 'coin') {
      if (plasticTheme) {
        drawPlasticGoldStud(ctx, x, y, spinFrame, false);
      } else {
        drawPixelGrid(ctx, COIN_FRAMES[spinFrame], COIN_PALETTE, x, y, 1);
      }
    } else if (item.kind === 'starCoin') {
      const pulse = Math.floor(state.elapsed * 8 + item.id) % 2 === 0;
      ctx.fillStyle = pulse ? 'rgba(255, 224, 92, 0.42)' : 'rgba(120, 248, 255, 0.35)';
      ctx.fillRect(x - 2, y - 2, 18, 18);
      if (plasticTheme) {
        drawPlasticGoldStud(ctx, x + 2, y + 1, 0, true);
      } else {
        drawPixelGrid(ctx, STAR_COIN_SPRITE, STAR_COIN_PALETTE, x, y, 1);
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(pulse ? x - 2 : x + 14, pulse ? y : y + 12, 2, 2);
    } else if (item.kind === 'boostRing') {
      const cx = Math.round(x + item.width * 0.5);
      const cy = Math.round(y + item.height * 0.5);
      const pulse = 0.72 + 0.28 * Math.sin(state.elapsed * 9 + item.id);
      ctx.save();
      // Soft outer cyan/gold aura halo
      ctx.strokeStyle = `rgba(88, 240, 255, ${(0.36 * pulse).toFixed(2)})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 8.5, 13.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Crisp bright golden gate ring
      ctx.strokeStyle = '#FFE05C';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 7, 12, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Inner hot-white kinetic sheen + forward chevron arrow
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 5.2, 10, 0, 0, Math.PI * 2);
      ctx.stroke();
      const arrowShift = Math.round(Math.sin(state.elapsed * 12 + item.id) * 1.5);
      ctx.fillStyle = '#78F8FF';
      ctx.fillRect(cx - 2 + arrowShift, cy - 3, 2, 2);
      ctx.fillRect(cx + arrowShift, cy - 1, 2, 2);
      ctx.fillRect(cx - 2 + arrowShift, cy + 1, 2, 2);
      // Orbiting sparkle pixel along ring rim
      const orbAng = state.elapsed * 6.5 + item.id;
      const ox = Math.round(cx + Math.cos(orbAng) * 7.5);
      const oy = Math.round(cy + Math.sin(orbAng) * 12.5);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(ox - 1, oy - 1, 2, 2);
      ctx.restore();
    } else if (item.kind === 'gift') {
      if (Math.floor(state.elapsed * 6 + item.id) % 2 === 0) {
        ctx.fillStyle = 'rgba(255, 224, 92, 0.45)';
        ctx.fillRect(x - 1, y - 1, 14, 14);
      }
      drawPixelGrid(ctx, GIFT_SPRITE, GIFT_PALETTE, x, y, 1);
    } else if (item.kind === 'shield') {
      drawPixelGrid(ctx, SHIELD_SPRITE, SHIELD_PALETTE, x, y, 1);
    } else if (item.kind === 'heart') {
      drawPixelGrid(ctx, HEART_SPRITE, HEART_PALETTE, x + 1, y + 1, 1);
    } else if (item.kind === 'magnet') {
      drawPixelGrid(ctx, MAGNET_SPRITE, MAGNET_PALETTE, x + 1, y + 1, 1);
    } else if (item.kind === 'doubleScore') {
      drawPixelGrid(ctx, DOUBLE_STAR_SPRITE, DOUBLE_STAR_PALETTE, x + 1, y + 1, 1);
    } else if (item.kind === 'slowMo') {
      drawPixelGrid(ctx, SLOWMO_SPRITE, SLOWMO_PALETTE, x + 1, y + 1, 1);
    } else if (item.kind === 'turboDash') {
      drawPixelGrid(ctx, TURBO_DASH_SPRITE, TURBO_DASH_PALETTE, x + 1, y + 1, 1);
    }
  }
}

function drawPlasticConeSpike(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  whiteFlash: boolean,
): void {
  // Iconic LEGO translucent red/orange 1x1 plastic cone piece on a dark studded brick base!
  const rx = Math.round(x);
  const ry = Math.round(y);
  if (whiteFlash) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(rx + 1, ry + 10, 12, 4);
    ctx.fillRect(rx + 3, ry + 5, 8, 5);
    ctx.fillRect(rx + 5, ry + 1, 4, 4);
    return;
  }
  // Dark baseplate rim
  ctx.fillStyle = '#181C2E';
  ctx.fillRect(rx, ry + 11, 14, 4);
  ctx.fillStyle = '#384464';
  ctx.fillRect(rx + 1, ry + 12, 12, 2);
  // Bright translucent red/orange plastic cone tiers
  ctx.fillStyle = '#8C1014';
  ctx.fillRect(rx + 1, ry + 7, 12, 5);
  ctx.fillRect(rx + 3, ry + 3, 8, 4);
  ctx.fillRect(rx + 5, ry, 4, 3);
  ctx.fillStyle = '#F02828';
  ctx.fillRect(rx + 2, ry + 8, 10, 3);
  ctx.fillRect(rx + 4, ry + 4, 6, 4);
  ctx.fillStyle = '#FF6C24';
  ctx.fillRect(rx + 5, ry + 1, 4, 3);
  // Glossy white plastic specular edge
  ctx.fillStyle = '#FFF4C8';
  ctx.fillRect(rx + 3, ry + 8, 2, 3);
  ctx.fillRect(rx + 4, ry + 4, 2, 3);
  ctx.fillRect(rx + 5, ry + 1, 2, 1);
}

function drawHazards(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  view: RenderViewport,
  christmasTheme = false,
  neonTheme = false,
  plasticTheme = false,
): void {
  const wingToggle = Math.floor(state.elapsed * 12) % 2 === 0;
  const warningX = view.cameraX + view.width - 18;
  for (let i = 0; i < state.hazards.length; i++) {
    const h = state.hazards[i];
    const flash = h.hitFlash > 0;

    if (h.kind === 'spike') {
      const count = h.width > 18 ? 2 : 1;
      const spGrid = christmasTheme ? XMAS_SPIKE_SPRITE : SPIKE_SPRITE;
      const spPal = christmasTheme
        ? XMAS_SPIKE_PALETTE
        : neonTheme
          ? NEON_SPIKE_PALETTE
          : SPIKE_PALETTE;
      ctx.fillStyle = 'rgba(10, 14, 28, 0.42)';
      ctx.fillRect(Math.round(h.x) + 1, GROUND_Y - 1, h.width - 2, 2);
      for (let s = 0; s < count; s++) {
        if (plasticTheme) {
          drawPlasticConeSpike(ctx, h.x + s * 14, h.y + 3, flash);
        } else {
          drawPixelGrid(ctx, spGrid, spPal, h.x + s * 14, h.y + 4, 1, flash);
        }
      }
    } else if (h.kind === 'hopper') {
      const hopIdle = christmasTheme ? XMAS_HOPPER_IDLE : HOPPER_IDLE;
      const hopCrouch = christmasTheme ? XMAS_HOPPER_CROUCH : HOPPER_CROUCH;
      const hopPal = christmasTheme
        ? XMAS_HOPPER_PALETTE
        : neonTheme
          ? NEON_HOPPER_PALETTE
          : plasticTheme
            ? PLASTIC_HOPPER_PALETTE
            : HOPPER_PALETTE;
      if (!h.stomped) {
        const alt = Math.max(0, GROUND_Y - (h.y + h.height));
        const sw = Math.max(6, Math.round(14 - alt * 0.1));
        ctx.fillStyle = 'rgba(10, 14, 28, 0.44)';
        ctx.fillRect(Math.round(h.x + (h.width - sw) * 0.5), GROUND_Y - 1, sw, 2);
      }
      ctx.save();
      if (h.stomped) {
        ctx.translate(Math.round(h.x + h.width * 0.5), Math.round(h.y + h.height * 0.5));
        ctx.scale(1, -1); // upside-down KO topple
        drawPixelGrid(ctx, hopIdle, hopPal, -9, -5, 1, flash);
      } else {
        const isTelegraph = h.telegraphTimer > 0;
        const grid = isTelegraph ? hopCrouch : hopIdle;
        const blinkFlash = isTelegraph && Math.floor(state.elapsed * 22) % 2 === 0;
        drawPixelGrid(ctx, grid, hopPal, h.x, h.y + 5, 1, flash || blinkFlash);
        if (plasticTheme) {
          // Tiny raised yellow brick stud atop hopper!
          const hx = Math.round(h.x) + 6;
          const hy = Math.round(h.y) + 3;
          ctx.fillStyle = '#122218';
          ctx.fillRect(hx - 1, hy, 6, 3);
          ctx.fillStyle = '#FFD618';
          ctx.fillRect(hx, hy + 1, 4, 2);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(hx, hy + 1, 2, 1);
        }
      }
      ctx.restore();
    } else if (h.kind === 'swooper') {
      const swUp = christmasTheme ? XMAS_SWOOPER_UP : SWOOPER_UP;
      const swDown = christmasTheme ? XMAS_SWOOPER_DOWN : SWOOPER_DOWN;
      const swPal = christmasTheme
        ? XMAS_SWOOPER_PALETTE
        : neonTheme
          ? NEON_SWOOPER_PALETTE
          : plasticTheme
            ? PLASTIC_SWOOPER_PALETTE
            : SWOOPER_PALETTE;
      if (h.telegraphTimer > 0 && !h.stomped) {
        const blink = Math.floor(state.elapsed * 20) % 2 === 0;
        const wy = Math.round(h.baseY + 2);
        ctx.fillStyle = neonTheme
          ? blink
            ? '#00F5FF'
            : '#FF2E97'
          : blink
            ? '#FFE048'
            : '#FF4858';
        ctx.fillRect(warningX, wy, 12, 12);
        ctx.fillStyle = '#141224';
        ctx.fillRect(warningX + 5, wy + 2, 2, 5);
        ctx.fillRect(warningX + 5, wy + 8, 2, 2);
      } else {
        ctx.save();
        if (h.stomped) {
          ctx.translate(Math.round(h.x + h.width * 0.5), Math.round(h.y + h.height * 0.5));
          ctx.scale(1, -1);
          drawPixelGrid(ctx, swUp, swPal, -10, -5, 1, flash);
        } else {
          drawPixelGrid(
            ctx,
            wingToggle ? swUp : swDown,
            swPal,
            h.x,
            h.y + 2,
            1,
            flash,
          );
        }
        ctx.restore();
      }
    } else if (h.kind === 'flame') {
      const x = Math.round(h.x);
      if (plasticTheme) {
        drawPlasticStudPlate(ctx, x, GROUND_Y - 11, 16, 11, '#2C344A', '#6C7898', '#101420');
      } else {
        ctx.fillStyle = '#141628';
        ctx.fillRect(x, GROUND_Y - 12, 16, 12);
        ctx.fillStyle = christmasTheme ? '#9E2A38' : neonTheme ? '#24104C' : '#586484';
        ctx.fillRect(x + 2, GROUND_Y - 10, 12, 10);
        ctx.fillStyle = christmasTheme ? '#F4FAFF' : neonTheme ? '#00F5FF' : '#92A2C8';
        ctx.fillRect(
          x + 1,
          GROUND_Y - 11,
          christmasTheme || neonTheme ? 14 : 4,
          christmasTheme || neonTheme ? 3 : 8,
        );
      }

      if (h.telegraphTimer > 0) {
        const pulse = Math.floor(state.elapsed * 24) % 2 === 0;
        ctx.fillStyle = neonTheme
          ? pulse
            ? '#78FFFF'
            : '#FF2E97'
          : pulse
            ? '#FFF4A8'
            : '#FF8828';
        ctx.fillRect(x + 3, GROUND_Y - 16, 10, 5);
        ctx.fillRect(x + 5, GROUND_Y - 20, 6, 4);
      } else if (h.isActive) {
        const flicker = Math.floor(state.elapsed * 18) % 2;
        if (plasticTheme) {
          // Stacked translucent LEGO orange/yellow flame bricks!
          drawPlasticStudPlate(ctx, x + 2, GROUND_Y - 21 + flicker, 12, 10, '#FF5C18', '#FFD090', '#982008');
          drawPlasticStudPlate(ctx, x + 4, GROUND_Y - 31 - flicker, 8, 10, '#FFA818', '#FFF4A8', '#A84808');
          drawPlasticStudPlate(ctx, x + 6, GROUND_Y - 38 + flicker, 4, 7, '#FFF458', '#FFFFFF', '#B87808');
        } else {
          ctx.fillStyle = neonTheme ? '#FF2E97' : '#E83828';
          ctx.fillRect(x + 2, GROUND_Y - 35 + flicker, 12, 24);
          ctx.fillRect(x + 4, GROUND_Y - 39 - flicker, 8, 6);
          ctx.fillStyle = neonTheme ? '#00F5FF' : '#FF9C28';
          ctx.fillRect(x + 4, GROUND_Y - 32, 8, 21);
          ctx.fillStyle = neonTheme ? '#FFFFFF' : '#FFF4A8';
          ctx.fillRect(x + 6, GROUND_Y - 26 + flicker, 4, 15);
        }
      }
    }
  }
}

const BOSS_SPRITE_MAP: Record<BossKind, { grid: PixelGrid; palette: Record<string, string> }> = {
  beetle: { grid: BOSS_BEETLE_SPRITE, palette: BOSS_BEETLE_PALETTE },
  golem: { grid: BOSS_GOLEM_SPRITE, palette: BOSS_GOLEM_PALETTE },
  drone: { grid: BOSS_DRONE_SPRITE, palette: BOSS_DRONE_PALETTE },
  wyrm: { grid: BOSS_WYRM_SPRITE, palette: BOSS_WYRM_PALETTE },
  krampus: { grid: BOSS_KRAMPUS_SPRITE, palette: BOSS_KRAMPUS_PALETTE },
  kraken: { grid: BOSS_KRAKEN_SPRITE, palette: BOSS_KRAKEN_PALETTE },
  automaton: { grid: BOSS_AUTOMATON_SPRITE, palette: BOSS_AUTOMATON_PALETTE },
  omega: { grid: BOSS_OMEGA_SPRITE, palette: BOSS_OMEGA_PALETTE },
};

function drawBoss(ctx: CanvasRenderingContext2D, state: GameState): void {
  const boss = state.boss;
  if (!boss) return;

  const { grid, palette } = BOSS_SPRITE_MAP[boss.kind];
  const bx = Math.round(boss.x);
  const by = Math.round(boss.y);

  // Boss ground shadow
  ctx.fillStyle = 'rgba(12, 14, 30, 0.45)';
  ctx.fillRect(bx + 4, GROUND_Y - 2, boss.width - 8, 4);

  // Omega Eclipse 3-phase cosmic radiant aura behind the Final Boss
  if (boss.kind === 'omega') {
    const phase = Math.max(1, state.omegaPhase);
    const cx = Math.round(bx + boss.width * 0.5);
    const cy = Math.round(by + boss.height * 0.5);
    const pulse = Math.round(Math.sin(state.elapsed * (4 + phase * 3)) * 3);
    const auraR = 24 + phase * 4 + pulse;
    ctx.fillStyle =
      phase === 3
        ? 'rgba(255, 72, 128, 0.28)'
        : phase === 2
          ? 'rgba(216, 88, 248, 0.26)'
          : 'rgba(136, 72, 200, 0.22)';
    ctx.fillRect(cx - auraR, cy - auraR + 4, auraR * 2, auraR * 2 - 8);
    ctx.fillRect(cx - auraR + 4, cy - auraR, auraR * 2 - 8, auraR * 2);

    // Inner solar eclipse gold corona ring for Phase 2 & 3
    if (phase >= 2) {
      const ringR = auraR - 4;
      ctx.fillStyle = phase === 3 ? 'rgba(255, 232, 88, 0.42)' : 'rgba(255, 136, 244, 0.34)';
      ctx.fillRect(cx - ringR, cy - ringR, ringR * 2, 2);
      ctx.fillRect(cx - ringR, cy + ringR - 2, ringR * 2, 2);
      ctx.fillRect(cx - ringR, cy - ringR, 2, ringR * 2);
      ctx.fillRect(cx + ringR - 2, cy - ringR, 2, ringR * 2);
    }

    // Orbiting cosmic eclipse shards (4 / 6 / 8 shards accelerating per phase)
    const shardCount = 2 + phase * 2;
    const orbitSpeed = 2.4 + phase * 1.4;
    for (let si = 0; si < shardCount; si++) {
      const a = state.elapsed * orbitSpeed + (si * Math.PI * 2) / shardCount;
      const sx = Math.round(cx + Math.cos(a) * (auraR + 2)) - 2;
      const sy = Math.round(cy + Math.sin(a) * (auraR - 2)) - 2;
      ctx.fillStyle =
        phase === 3
          ? si % 2 === 0
            ? '#FFE858'
            : '#FF4878'
          : si % 2 === 0
            ? '#FF88F4'
            : '#78F8FF';
      ctx.fillRect(sx, sy, 4, 4);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(sx + 1, sy + 1, 2, 2);
    }
  }

  // Clear telegraph aura & flashing "!" badge right before boss charges or attacks
  const cycle = boss.phaseTimer % 4.6;
  const chargeWarning = boss.phaseTimer > 0 && cycle >= 1.7 && cycle < 2.2;
  if (chargeWarning || (boss.attackTimer < 0.45 && boss.x <= boss.targetX + 20)) {
    ctx.fillStyle = chargeWarning ? 'rgba(255, 56, 88, 0.38)' : 'rgba(255, 168, 56, 0.28)';
    ctx.fillRect(bx - 3, by - 3, boss.width + 6, boss.height + 6);
    if (chargeWarning && Math.floor(state.elapsed * 18) % 2 === 0) {
      const ex = bx + Math.round(boss.width / 2) - 4;
      const ey = by - 14;
      ctx.fillStyle = '#121324';
      ctx.fillRect(ex - 1, ey - 1, 10, 12);
      ctx.fillStyle = '#FF4858';
      ctx.fillRect(ex, ey, 8, 10);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(ex + 3, ey + 1, 2, 5);
      ctx.fillRect(ex + 3, ey + 7, 2, 2);
    }
  }

  drawPixelGrid(ctx, grid, palette, bx, by, 2, boss.hitFlash > 0);
}

function drawBossProjectiles(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  christmasTheme = false,
): void {
  if (!state.bossProjectiles || state.bossProjectiles.length === 0) return;
  const bossKind = state.boss?.kind;
  const isFrost = christmasTheme || bossKind === 'krampus';
  const isKraken = bossKind === 'kraken';
  const isOmega = bossKind === 'omega';
  const pulse = Math.floor(state.elapsed * 16) % 2 === 0;
  for (let i = 0; i < state.bossProjectiles.length; i++) {
    const pr = state.bossProjectiles[i];
    const sz = Math.max(6, Math.round(pr.size));

    // Chrono Automaton & Omega returning gear-saw boomerangs
    if (pr.returning) {
      const cx = Math.round(pr.x);
      const cy = Math.round(pr.y);
      const r = Math.max(5, Math.round(sz * 0.55));
      const spin = state.elapsed * (pr.vx >= 0 ? -15 : 15);
      // Motion trail opposite to velocity
      const tailDir = pr.vx >= 0 ? -1 : 1;
      ctx.fillStyle = isOmega ? 'rgba(255, 136, 244, 0.55)' : 'rgba(244, 200, 96, 0.55)';
      ctx.fillRect(cx + tailDir * (r + 1) - (tailDir < 0 ? 5 : 0), cy - 2, 5, 4);
      ctx.fillRect(cx + tailDir * (r + 6) - (tailDir < 0 ? 3 : 0), cy - 1, 3, 2);
      // Spinning sawtooth gear
      drawSteppedBrassGear(
        ctx,
        cx,
        cy,
        r,
        6,
        spin,
        isOmega ? '#D858F8' : '#E8A838',
        isOmega ? '#FFE858' : '#FFF4A8',
        '#141020',
      );
      // Blazing red/cyan core indicating returning danger
      ctx.fillStyle = pr.vx > 0 ? '#FF4868' : isOmega ? '#78F8FF' : '#FFFFFF';
      ctx.fillRect(cx - 1, cy - 1, 3, 3);
      continue;
    }

    const x = Math.round(pr.x - sz * 0.5);
    const y = Math.round(pr.y - sz * 0.5);
    // Outer retro glow halo
    ctx.fillStyle = isFrost
      ? 'rgba(88, 240, 255, 0.4)'
      : isKraken
        ? 'rgba(88, 248, 232, 0.45)'
        : isOmega
          ? 'rgba(216, 88, 248, 0.48)'
          : 'rgba(255, 72, 168, 0.4)';
    ctx.fillRect(x - 2, y - 2, sz + 4, sz + 4);
    // Crisp dark outline
    ctx.fillStyle = '#121324';
    ctx.fillRect(x - 1, y - 1, sz + 2, sz + 2);
    // Energy/frost/abyssal orb body
    ctx.fillStyle = isFrost
      ? pulse
        ? '#78F4FF'
        : '#38B8F8'
      : isKraken
        ? pulse
          ? '#98FFF4'
          : '#38D8C8'
        : isOmega
          ? pulse
            ? '#FF88F4'
            : '#FFE858'
          : pulse
            ? '#FF58A8'
            : '#FFE048';
    ctx.fillRect(x, y, sz, sz);
    // White-hot pixel core glint
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x + 2, y + 2, Math.max(2, sz - 4), Math.max(2, sz - 4));
    // Trailing energy tail (orbs travel left)
    ctx.fillStyle = isFrost || isKraken ? 'rgba(168, 244, 255, 0.7)' : 'rgba(255, 168, 88, 0.7)';
    ctx.fillRect(x + sz + 1, y + 2, 4, Math.max(2, sz - 4));
    ctx.fillRect(x + sz + 5, y + 3, 2, Math.max(1, sz - 6));
  }
}

export { drawPlatforms, drawPickups, drawHazards, drawBoss, drawBossProjectiles };
