import { GROUND_Y } from '../constants';
import { HAIR_OPTIONS, OUTFIT_OPTIONS, SCARF_OPTIONS, SKIN_OPTIONS } from '../creator';
import type {
  BiomePalette,
  BossKind,
  CharacterId,
  GameState,
  RenderViewport,
} from '../types';
import { hexToRgba } from './backdropRenderer';

interface HeroStyle {
  body: string;
  bodyDark: string;
  accent: string;
  skin: string;
  hair: string;
  scarf: string;
  visor: string;
}

const HERO_STYLES: Record<Exclude<CharacterId, 'custom'>, HeroStyle> = {
  stride: { body: '#3B82F6', bodyDark: '#1E3A8A', accent: '#38BDF8', skin: '#FFD7B5', hair: '#3B2314', scarf: '#F43F5E', visor: '#FFFFFF' },
  lily: { body: '#EC4899', bodyDark: '#831843', accent: '#FBCFE8', skin: '#FFE0C4', hair: '#F59E0B', scarf: '#A855F7', visor: '#FFF5F8' },
  knight: { body: '#94A3B8', bodyDark: '#334155', accent: '#FACC15', skin: '#E2E8F0', hair: '#CBD5E1', scarf: '#EF4444', visor: '#38BDF8' },
  ninja: { body: '#1E1B4B', bodyDark: '#09071A', accent: '#A855F7', skin: '#FCD5B5', hair: '#0F172A', scarf: '#E11D48', visor: '#22D3EE' },
  astro: { body: '#F8FAFC', bodyDark: '#94A3B8', accent: '#06B6D4', skin: '#E0F2FE', hair: '#38BDF8', scarf: '#0EA5E9', visor: '#22D3EE' },
  volt: { body: '#FACC15', bodyDark: '#A16207', accent: '#38BDF8', skin: '#FEF3C7', hair: '#FDE047', scarf: '#06B6D4', visor: '#0EA5E9' },
  golem: { body: '#78716C', bodyDark: '#44403C', accent: '#34D399', skin: '#A8A29E', hair: '#57534E', scarf: '#10B981', visor: '#6EE7B7' },
};

function resolveHeroStyle(state: GameState): HeroStyle {
  if (state.characterId === 'custom' && state.customCharacter) {
    const cfg = state.customCharacter;
    const outfit = OUTFIT_OPTIONS.find((o) => o.id === cfg.outfitId) ?? OUTFIT_OPTIONS[0];
    const skin = SKIN_OPTIONS.find((o) => o.id === cfg.skinId) ?? SKIN_OPTIONS[0];
    const hair = HAIR_OPTIONS.find((o) => o.id === cfg.hairId) ?? HAIR_OPTIONS[0];
    const scarf = SCARF_OPTIONS.find((o) => o.id === cfg.scarfId) ?? SCARF_OPTIONS[0];
    return {
      body: outfit.primary,
      bodyDark: outfit.secondary ?? outfit.primary,
      accent: scarf.primary,
      skin: skin.primary,
      hair: hair.primary,
      scarf: scarf.primary,
      visor: '#FFFFFF',
    };
  }
  const key = state.characterId === 'custom' ? 'stride' : state.characterId;
  return HERO_STYLES[key] ?? HERO_STYLES.stride;
}

/**
 * Draws lush illustrated terrain strata, beveled biome turf, snow cover, wet sheen,
 * and interactive surface patches (puddles, ice patches, snowdrifts).
 */
export function drawIllustratedGround(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  biome: BiomePalette,
  view: RenderViewport,
  neonTheme: boolean,
): void {
  const left = view.cameraX - 12;
  const width = view.width + 24;
  const bottom = view.height - view.worldOffsetY + 12;
  const groundH = Math.max(48, bottom - GROUND_Y);

  // 1. Deep layered earth gradient
  const dirtGrad = ctx.createLinearGradient(0, GROUND_Y, 0, GROUND_Y + groundH);
  dirtGrad.addColorStop(0, biome.dirtMain);
  dirtGrad.addColorStop(0.55, biome.dirtDark);
  dirtGrad.addColorStop(1, '#070914');
  ctx.fillStyle = dirtGrad;
  ctx.fillRect(left, GROUND_Y, width, groundH);

  // 2. Smooth scrolling subterranean strata stones
  const scroll = state.worldScroll;
  const spacing = 44;
  const first = Math.floor((left + scroll) / spacing) - 1;
  const last = Math.ceil((left + width + scroll) / spacing) + 1;
  ctx.save();
  ctx.fillStyle = hexToRgba(biome.dirtAccent, 0.22);
  for (let i = first; i <= last; i++) {
    const x = i * spacing - scroll;
    const w = 18 + (Math.abs(i * 13) % 16);
    const y = GROUND_Y + 13 + (Math.abs(i * 7) % 14);
    roundRect(ctx, x, y, w, 7, 3.5);
    ctx.fill();
  }
  ctx.restore();

  // 3. Top beveled turf / neon rail / snow blanket
  const snowCover = state.weather.snowAccumulation;
  const turfGrad = ctx.createLinearGradient(0, GROUND_Y - 1, 0, GROUND_Y + 9);
  if (snowCover > 0.45) {
    turfGrad.addColorStop(0, '#FFFFFF');
    turfGrad.addColorStop(0.6, '#C8ECFF');
    turfGrad.addColorStop(1, '#78B4E0');
  } else {
    turfGrad.addColorStop(0, biome.grassTop);
    turfGrad.addColorStop(1, biome.grassTrim);
  }
  ctx.fillStyle = turfGrad;
  ctx.fillRect(left, GROUND_Y, width, 8);

  // Crisp top highlight rim
  ctx.fillStyle = neonTheme
    ? 'rgba(0, 245, 255, 0.92)'
    : snowCover > 0.45
      ? 'rgba(255, 255, 255, 0.95)'
      : 'rgba(255, 255, 255, 0.32)';
  ctx.fillRect(left, GROUND_Y, width, 1.6);

  // 4. Interactive Weather Surface Patches (Puddles, Ice Patches, Snowdrifts)
  const patches = state.weather.puddlesAndPatches;
  for (let i = 0; i < patches.length; i++) {
    const patch = patches[i];
    ctx.save();
    if (patch.kind === 'puddle') {
      const pGrad = ctx.createLinearGradient(patch.x, GROUND_Y, patch.x + patch.width, GROUND_Y + 5);
      pGrad.addColorStop(0, 'rgba(64, 184, 244, 0.85)');
      pGrad.addColorStop(0.5, 'rgba(186, 244, 255, 0.95)');
      pGrad.addColorStop(1, 'rgba(56, 168, 232, 0.85)');
      ctx.fillStyle = pGrad;
      roundRect(ctx, patch.x, GROUND_Y - 0.8, patch.width, 4.4, 2.2);
      ctx.fill();
      // Shimmering ripple line
      const rip = Math.sin(state.elapsed * 8 + patch.id) * 4;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.fillRect(patch.x + patch.width * 0.25 + rip, GROUND_Y + 0.5, patch.width * 0.32, 1.1);
    } else if (patch.kind === 'ice') {
      const iGrad = ctx.createLinearGradient(patch.x, GROUND_Y - 1, patch.x, GROUND_Y + 6);
      iGrad.addColorStop(0, '#E0FAFF');
      iGrad.addColorStop(0.55, '#7CE0FF');
      iGrad.addColorStop(1, '#38A0D8');
      ctx.fillStyle = iGrad;
      roundRect(ctx, patch.x, GROUND_Y - 1, patch.width, 6, 2.5);
      ctx.fill();
      // Specular diagonal glint
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(patch.x + 8, GROUND_Y + 4);
      ctx.lineTo(patch.x + 15, GROUND_Y - 0.5);
      ctx.moveTo(patch.x + patch.width - 18, GROUND_Y + 4);
      ctx.lineTo(patch.x + patch.width - 11, GROUND_Y - 0.5);
      ctx.stroke();
    } else {
      // Soft pillowy snowdrift
      ctx.fillStyle = '#F0FAFF';
      ctx.beginPath();
      ctx.moveTo(patch.x, GROUND_Y + 2);
      ctx.quadraticCurveTo(patch.x + patch.width * 0.5, GROUND_Y - 7, patch.x + patch.width, GROUND_Y + 2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

export function drawIllustratedGeysers(ctx: CanvasRenderingContext2D, state: GameState): void {
  for (let i = 0; i < state.geysers.length; i++) {
    const g = state.geysers[i];
    ctx.save();
    // Vent nozzle
    ctx.fillStyle = '#1E3A5F';
    roundRect(ctx, g.x + 2, GROUND_Y - 4, g.width - 4, 6, 2);
    ctx.fill();
    if (g.active) {
      const grad = ctx.createLinearGradient(0, GROUND_Y, 0, GROUND_Y - g.height);
      grad.addColorStop(0, 'rgba(88, 248, 232, 0.52)');
      grad.addColorStop(0.7, 'rgba(152, 255, 244, 0.2)');
      grad.addColorStop(1, 'rgba(152, 255, 244, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(g.x, GROUND_Y - g.height, g.width, g.height);
    }
    ctx.restore();
  }
}

export function drawIllustratedPlatforms(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  biome: BiomePalette,
  neonTheme: boolean,
): void {
  for (let i = 0; i < state.platforms.length; i++) {
    const plat = state.platforms[i];
    ctx.save();
    if (plat.kind === 'zipRail') {
      // Glowing illustrated energy grind rail
      const glow = ctx.createLinearGradient(plat.x, plat.y, plat.x + plat.width, plat.y);
      glow.addColorStop(0, '#38BDF8');
      glow.addColorStop(0.5, '#FDE047');
      glow.addColorStop(1, '#38BDF8');
      ctx.fillStyle = glow;
      roundRect(ctx, plat.x, plat.y, plat.width, 4.5, 2.2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(plat.x + 2, plat.y + 0.8, plat.width - 4, 1.2);
    } else if (plat.kind === 'spring') {
      // Bouncy illustrated spring pad
      const bounceOffset = plat.springAnimTimer && plat.springAnimTimer > 0 ? -3 : 0;
      ctx.fillStyle = '#475569';
      roundRect(ctx, plat.x + 4, plat.y + 4, plat.width - 8, plat.height - 2, 2);
      ctx.fill();
      ctx.fillStyle = '#F43F5E';
      roundRect(ctx, plat.x, plat.y + bounceOffset, plat.width, 5.5, 2.5);
      ctx.fill();
      ctx.fillStyle = '#FDE047';
      ctx.fillRect(plat.x + 4, plat.y + bounceOffset + 1, plat.width - 8, 1.8);
    } else {
      const shakeX = plat.crumbling ? Math.sin(state.elapsed * 55) * 1.4 : 0;
      const px = plat.x + shakeX;
      const bodyGrad = ctx.createLinearGradient(0, plat.y, 0, plat.y + plat.height);
      if (plat.kind === 'crumbling') {
        bodyGrad.addColorStop(0, '#D97706');
        bodyGrad.addColorStop(1, '#78350F');
      } else if (plat.kind === 'moving') {
        bodyGrad.addColorStop(0, '#38BDF8');
        bodyGrad.addColorStop(1, '#1E3A8A');
      } else {
        bodyGrad.addColorStop(0, biome.dirtMain);
        bodyGrad.addColorStop(1, biome.dirtDark);
      }
      ctx.fillStyle = bodyGrad;
      roundRect(ctx, px, plat.y, plat.width, plat.height, 4);
      ctx.fill();

      // Top cap highlight
      ctx.fillStyle =
        plat.kind === 'crumbling'
          ? '#FCD34D'
          : plat.kind === 'moving'
            ? '#BAE6FD'
            : state.weather.snowAccumulation > 0.45
              ? '#F0FAFF'
              : biome.grassTop;
      roundRect(ctx, px, plat.y, plat.width, 4, 2);
      ctx.fill();

      if (neonTheme) {
        ctx.strokeStyle = '#00F5FF';
        ctx.lineWidth = 1;
        roundRect(ctx, px, plat.y, plat.width, plat.height, 4);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

export function drawIllustratedPickups(ctx: CanvasRenderingContext2D, state: GameState): void {
  for (let i = 0; i < state.pickups.length; i++) {
    const pk = state.pickups[i];
    if (pk.collected) continue;
    const cx = pk.x + pk.width * 0.5;
    const cy = pk.y + pk.height * 0.5 + Math.sin(state.elapsed * 5 + pk.bobOffset) * 2.4;
    const r = pk.width * 0.48;

    ctx.save();
    if (pk.kind === 'coin' || pk.kind === 'starCoin') {
      const spin = 0.65 + 0.35 * Math.abs(Math.cos(state.elapsed * 4.5 + pk.bobOffset));
      const grad = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.25, 1, cx, cy, r);
      grad.addColorStop(0, '#FFFBEB');
      grad.addColorStop(0.45, pk.kind === 'starCoin' ? '#FDE047' : '#FACC15');
      grad.addColorStop(1, '#B45309');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(cx, cy, r * spin, r, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 1;
      ctx.stroke();
    } else if (pk.kind === 'heart') {
      ctx.fillStyle = '#F43F5E';
      ctx.beginPath();
      ctx.moveTo(cx, cy + r * 0.85);
      ctx.bezierCurveTo(cx - r * 1.2, cy + r * 0.1, cx - r * 1.1, cy - r * 0.9, cx, cy - r * 0.25);
      ctx.bezierCurveTo(cx + r * 1.1, cy - r * 0.9, cx + r * 1.2, cy + r * 0.1, cx, cy + r * 0.85);
      ctx.fill();
    } else {
      // Shimmering power-up orb
      const color =
        pk.kind === 'shield'
          ? '#38BDF8'
          : pk.kind === 'magnet'
            ? '#E879F9'
            : pk.kind === 'doubleScore'
              ? '#FACC15'
              : pk.kind === 'slowMo'
                ? '#22D3EE'
                : pk.kind === 'turboDash'
                  ? '#FB923C'
                  : '#34D399';
      const grad = ctx.createRadialGradient(cx - 2, cy - 2, 1, cx, cy, r + 1);
      grad.addColorStop(0, '#FFFFFF');
      grad.addColorStop(0.45, color);
      grad.addColorStop(1, '#0F172A');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 0.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();
  }
}

export function drawIllustratedHazards(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  neonTheme: boolean,
): void {
  for (let i = 0; i < state.hazards.length; i++) {
    const h = state.hazards[i];
    ctx.save();
    const cx = h.x + h.width * 0.5;
    const cy = h.y + h.height * 0.5;
    if (h.stomped) {
      ctx.globalAlpha = Math.max(0.2, h.koTimer / 0.55);
      ctx.translate(cx, cy);
      ctx.rotate(state.elapsed * 14);
      ctx.translate(-cx, -cy);
    }

    if (h.kind === 'spike') {
      const grad = ctx.createLinearGradient(cx, h.y, cx, h.y + h.height);
      grad.addColorStop(0, neonTheme ? '#FF2E97' : '#F87171');
      grad.addColorStop(0.5, neonTheme ? '#9333EA' : '#991B1B');
      grad.addColorStop(1, '#1E1B4B');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(h.x, h.y + h.height);
      ctx.lineTo(cx, h.y);
      ctx.lineTo(h.x + h.width, h.y + h.height);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = neonTheme ? '#00F5FF' : '#FCA5A5';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    } else if (h.kind === 'hopper') {
      // Illustrated armored beetle/slime creature
      const grad = ctx.createRadialGradient(cx - 2, cy - 3, 2, cx, cy, h.width * 0.7);
      grad.addColorStop(0, h.hitFlash > 0 ? '#FFFFFF' : '#A855F7');
      grad.addColorStop(1, '#3B0764');
      ctx.fillStyle = grad;
      roundRect(ctx, h.x, h.y + 2, h.width, h.height - 2, 7);
      ctx.fill();
      // Glowing eyes
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(h.x + 5, h.y + 8, 2.2, 0, Math.PI * 2);
      ctx.arc(h.x + 11, h.y + 8, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (h.kind === 'swooper') {
      // Winged aerial drone/bat
      const flap = Math.sin(state.elapsed * 18 + h.id) * 5;
      ctx.fillStyle = neonTheme ? '#00F5FF' : '#FB7185';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.quadraticCurveTo(h.x - 4, cy - 8 + flap, h.x - 6, cy + flap);
      ctx.lineTo(cx, cy + 4);
      ctx.quadraticCurveTo(h.x + h.width + 4, cy - 8 + flap, h.x + h.width + 6, cy + flap);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#1E1B4B';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 1, 7, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F43F5E';
      ctx.beginPath();
      ctx.arc(cx - 2.5, cy, 1.8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Illustrated animated flame jet
      const flicker = Math.sin(state.elapsed * 26 + h.id) * 2.5;
      const fGrad = ctx.createLinearGradient(cx, h.y + h.height, cx, h.y);
      fGrad.addColorStop(0, '#EF4444');
      fGrad.addColorStop(0.55, '#F97316');
      fGrad.addColorStop(1, '#FEF08A');
      ctx.fillStyle = fGrad;
      ctx.beginPath();
      ctx.moveTo(h.x + 1, h.y + h.height);
      ctx.quadraticCurveTo(h.x - 2, cy, cx + flicker, h.y);
      ctx.quadraticCurveTo(h.x + h.width + 2, cy, h.x + h.width - 1, h.y + h.height);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

/**
 * Draws the Full High-Res Illustrated Articulated Hero Rig with Verlet-simulated scarf/cape,
 * spring-damper squash/stretch, dynamic forward tilt, limbs, hats, wings, and shield dome.
 */
export function drawIllustratedPlayer(ctx: CanvasRenderingContext2D, state: GameState): void {
  const p = state.player;
  const style = resolveHeroStyle(state);

  // 1. Flowing Verlet-simulated Scarf / Cape Ribbon (drawn behind hero body)
  if (p.cloth && p.cloth.length >= 2 && !p.koActive) {
    ctx.save();
    const capeColor =
      state.capeId === 'hero'
        ? '#EF4444'
        : state.capeId === 'wings'
          ? '#E0F2FE'
          : style.scarf;
    ctx.strokeStyle = capeColor;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 1; i < p.cloth.length; i++) {
      const a = p.cloth[i - 1];
      const b = p.cloth[i];
      ctx.lineWidth = Math.max(1.8, 5.2 - i * 0.75);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 2. Main Articulated Body Transform (feet-anchored squash/stretch + dynamic tilt)
  const cx = p.x + p.width * 0.5;
  const feetY = p.y;
  const blinkAlpha = p.invulnTimer > 0 && Math.floor(state.elapsed * 20) % 2 === 0 ? 0.45 : 1;

  ctx.save();
  ctx.globalAlpha = blinkAlpha;
  ctx.translate(cx, feetY);
  if (p.koActive) {
    ctx.rotate(p.koRot);
  } else {
    ctx.rotate(p.tiltAngle);
    ctx.scale(p.scaleX, p.scaleY);
  }

  const runPhase = p.runCycleDist * 0.24;
  const legSwing = p.onGround && !p.isDucking ? Math.sin(runPhase) * 6 : p.vy < 0 ? 4 : -3;
  const armSwing = -legSwing * 0.85;
  const duckOffset = p.isDucking ? 9 : 0;

  // Back leg
  ctx.strokeStyle = style.bodyDark;
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-1, -9 + duckOffset * 0.4);
  ctx.lineTo(-1 - legSwing * 0.7, -1);
  ctx.stroke();

  // Back arm
  ctx.strokeStyle = style.bodyDark;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(0, -15 + duckOffset);
  ctx.lineTo(armSwing * 0.65, -9 + duckOffset);
  ctx.stroke();

  // Torso (smooth shaded illustrated tunic/armor)
  const torsoGrad = ctx.createLinearGradient(-6, -18 + duckOffset, 6, -6 + duckOffset * 0.4);
  torsoGrad.addColorStop(0, p.hitFlashTimer > 0 ? '#FFFFFF' : style.body);
  torsoGrad.addColorStop(1, p.hitFlashTimer > 0 ? '#FFE4E6' : style.bodyDark);
  ctx.fillStyle = torsoGrad;
  roundRect(ctx, -6, -18 + duckOffset, 12, p.isDucking ? 9 : 11, 4);
  ctx.fill();

  // Accent chest stripe
  ctx.fillStyle = style.accent;
  roundRect(ctx, -2, -16 + duckOffset, 6, 3.2, 1.5);
  ctx.fill();

  // Front leg
  ctx.strokeStyle = style.body;
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.moveTo(1, -9 + duckOffset * 0.4);
  ctx.lineTo(1 + legSwing * 0.8, -1);
  ctx.stroke();

  // Front arm
  ctx.strokeStyle = style.accent;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(1, -15 + duckOffset);
  ctx.lineTo(2 - armSwing * 0.75, -10 + duckOffset);
  ctx.stroke();

  // Head
  const headY = -21 + duckOffset;
  ctx.fillStyle = style.skin;
  ctx.beginPath();
  ctx.arc(0.5, headY, 5.6, 0, Math.PI * 2);
  ctx.fill();

  // Hair / Helmet crest
  ctx.fillStyle = style.hair;
  ctx.beginPath();
  ctx.arc(0, headY - 1.2, 5.8, Math.PI * 0.95, Math.PI * 2.1);
  ctx.fill();

  // Expressive eye / glowing visor
  ctx.fillStyle = style.visor;
  roundRect(ctx, 1.5, headY - 1.6, 4.4, 2.4, 1.2);
  ctx.fill();

  // Optional Hats
  if (state.hatId === 'crown') {
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.moveTo(-4, headY - 5);
    ctx.lineTo(-3, headY - 9.5);
    ctx.lineTo(0, headY - 7);
    ctx.lineTo(3, headY - 9.5);
    ctx.lineTo(4.5, headY - 5);
    ctx.closePath();
    ctx.fill();
  } else if (state.hatId === 'halo') {
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0.5, headY - 9, 5.5, 1.8, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (state.hatId === 'santa') {
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.moveTo(-5, headY - 4);
    ctx.quadraticCurveTo(0, headY - 13, 5, headY - 4);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(-5.5, headY - 5, 11, 2.2);
  }

  ctx.restore();

  // 3. Fresnel Shield Dome
  if (p.shieldActive && !p.koActive) {
    ctx.save();
    const sy = p.y - p.height * 0.52;
    const r = 17 + Math.sin(state.elapsed * 6) * 1.2;
    const sGrad = ctx.createRadialGradient(cx, sy, r * 0.55, cx, sy, r);
    sGrad.addColorStop(0, 'rgba(56, 189, 248, 0.04)');
    sGrad.addColorStop(0.8, 'rgba(56, 189, 248, 0.25)');
    sGrad.addColorStop(1, 'rgba(186, 230, 253, 0.8)');
    ctx.fillStyle = sGrad;
    ctx.beginPath();
    ctx.arc(cx, sy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 4. Ground Slam Shockwave Ring
  if (p.slamShockwaveTimer > 0) {
    const progress = 1 - Math.min(1, p.slamShockwaveTimer / 0.28);
    const rad = p.slamShockwaveRadius * (0.35 + progress * 0.85);
    ctx.save();
    ctx.strokeStyle = `rgba(255, 224, 92, ${(1 - progress).toFixed(3)})`;
    ctx.lineWidth = 3 * (1 - progress) + 1;
    ctx.beginPath();
    ctx.ellipse(cx, GROUND_Y - 1, rad, rad * 0.28, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

export function drawIllustratedPet(ctx: CanvasRenderingContext2D, state: GameState): void {
  if (state.petId === 'none' || state.player.koActive) return;
  const px = state.player.x - 16;
  const py = state.player.y - state.player.height - 6 + Math.sin(state.elapsed * 5.5) * 4;
  const color =
    state.petId === 'fox'
      ? '#FB923C'
      : state.petId === 'owl'
        ? '#A78BFA'
        : state.petId === 'dragon'
          ? '#34D399'
          : state.petId === 'phoenix'
            ? '#F43F5E'
            : state.petId === 'cyberCat'
              ? '#22D3EE'
              : '#D97706';

  ctx.save();
  const grad = ctx.createRadialGradient(px - 1, py - 1, 1, px, py, 7);
  grad.addColorStop(0, '#FFFFFF');
  grad.addColorStop(0.4, color);
  grad.addColorStop(1, '#0F172A');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(px, py, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(px + 2, py - 1, 1.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawIllustratedBossAndProjectiles(ctx: CanvasRenderingContext2D, state: GameState): void {
  const b = state.boss;
  if (b) {
    ctx.save();
    const cx = b.x + b.width * 0.5;
    const cy = b.y + b.height * 0.5;
    const colors: Record<BossKind, [string, string]> = {
      beetle: ['#F59E0B', '#78350F'],
      golem: ['#64748B', '#1E293B'],
      drone: ['#06B6D4', '#164E63'],
      wyrm: ['#EC4899', '#701A75'],
      krampus: ['#EF4444', '#450A0A'],
      kraken: ['#14B8A6', '#134E4A'],
      automaton: ['#EAB308', '#713F12'],
      omega: ['#A855F7', '#1E1B4B'],
    };
    const [hi, lo] = colors[b.kind] ?? ['#A855F7', '#1E1B4B'];
    const grad = ctx.createRadialGradient(cx - 4, cy - 6, 4, cx, cy, b.width * 0.7);
    grad.addColorStop(0, b.hitFlash > 0 ? '#FFFFFF' : hi);
    grad.addColorStop(1, b.hitFlash > 0 ? '#FECDD3' : lo);
    ctx.fillStyle = grad;
    roundRect(ctx, b.x, b.y, b.width, b.height, 10);
    ctx.fill();
    ctx.strokeStyle = b.enraged ? '#F43F5E' : '#F8FAFC';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Glowing boss core eyes
    ctx.fillStyle = b.enraged ? '#FF2E97' : '#FDE047';
    ctx.beginPath();
    ctx.arc(cx - 6, cy - 3, 3.5, 0, Math.PI * 2);
    ctx.arc(cx + 6, cy - 3, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  for (let i = 0; i < state.bossProjectiles.length; i++) {
    const pr = state.bossProjectiles[i];
    ctx.save();
    const g = ctx.createRadialGradient(pr.x, pr.y, 1, pr.x, pr.y, pr.size + 2);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.5, pr.returning ? '#FDE047' : '#F43F5E');
    g.addColorStop(1, 'rgba(244, 63, 94, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(pr.x, pr.y, pr.size + 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

export function drawGhostAndFlag(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  view: RenderViewport,
): void {
  // Best Distance Flag
  if (state.runStartBestDistance >= 25) {
    const flagScreenX = state.player.x + (state.runStartBestDistance - state.distance) / 0.085;
    if (flagScreenX >= view.cameraX - 24 && flagScreenX <= view.cameraX + view.width + 24) {
      ctx.save();
      ctx.strokeStyle = '#F8FAFC';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(flagScreenX, GROUND_Y);
      ctx.lineTo(flagScreenX, GROUND_Y - 34);
      ctx.stroke();
      ctx.fillStyle = state.bestDistanceFlagPassed ? '#34D399' : '#FACC15';
      ctx.beginPath();
      ctx.moveTo(flagScreenX, GROUND_Y - 34);
      ctx.lineTo(flagScreenX + 16, GROUND_Y - 29);
      ctx.lineTo(flagScreenX, GROUND_Y - 23);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // Translucent Ghost Runner
  if (state.ghostState) {
    const gx = state.player.x + (state.ghostState.distanceMeters - state.distance) / 0.085;
    const gy = state.ghostState.feetY;
    if (gx >= view.cameraX - 24 && gx <= view.cameraX + view.width + 24) {
      ctx.save();
      ctx.globalAlpha = 0.48;
      ctx.fillStyle = '#38BDF8';
      roundRect(ctx, gx, gy - 22, 14, 22, 6);
      ctx.fill();
      ctx.restore();
    }
  }
}

export function drawParticlesDebrisAndPopups(ctx: CanvasRenderingContext2D, state: GameState): void {
  // 1. Soft glowing particles
  for (let i = 0; i < state.particles.length; i++) {
    const pt = state.particles[i];
    if (!pt.active) continue;
    const alpha = Math.max(0, pt.life / pt.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, Math.max(1, pt.size * 0.65), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 2. Rigid-body rotating debris particles (shattering shards, puddle droplets, sparks)
  for (let i = 0; i < state.debris.length; i++) {
    const d = state.debris[i];
    if (!d.active) continue;
    const alpha = Math.max(0, d.life / d.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(d.x, d.y);
    ctx.rotate(d.rotation);
    ctx.fillStyle = d.color;
    if (d.shape === 'droplet') {
      ctx.beginPath();
      ctx.ellipse(0, 0, d.size * 0.7, d.size * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (d.shape === 'spark') {
      ctx.fillRect(-d.size, -0.8, d.size * 2, 1.6);
    } else {
      ctx.beginPath();
      ctx.moveTo(-d.size * 0.6, -d.size * 0.4);
      ctx.lineTo(d.size * 0.7, -d.size * 0.2);
      ctx.lineTo(d.size * 0.3, d.size * 0.6);
      ctx.lineTo(-d.size * 0.5, d.size * 0.4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // 3. Crisp floating combat/bonus text
  for (let i = 0; i < state.floatingTexts.length; i++) {
    const ft = state.floatingTexts[i];
    if (!ft.active) continue;
    const alpha = Math.max(0, Math.min(1, (ft.life / ft.maxLife) * 1.4));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = 'bold 8.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = 'rgba(8, 12, 24, 0.85)';
    ctx.strokeText(ft.text, ft.x, ft.y);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  }
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}
