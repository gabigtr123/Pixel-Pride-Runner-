import {
  ASTRO_GLIDE_MAX_FALL,
  GROUND_Y,
  MAX_FLOATING_TEXTS,
  MAX_PARTICLES,
  NINJA_SMOKE_DASH_DURATION,
  VIRTUAL_WIDTH,
} from "../constants";
import { buildCustomSpriteSet } from "../creator";
import { getEffectiveHeroPerk } from "../engine";
import {
  CHARACTER_SPRITES,
  drawPixelGrid,
  PET_CYBER_CAT_PALETTE,
  PET_CYBER_CAT_SPRITE,
  PET_DRAGON_PALETTE,
  PET_DRAGON_SPRITE,
  PET_FOX_PALETTE,
  PET_FOX_SPRITE,
  PET_OWL_PALETTE,
  PET_OWL_SPRITE,
  PET_PHOENIX_PALETTE,
  PET_PHOENIX_SPRITE,
  PET_REINDEER_PALETTE,
  PET_REINDEER_SPRITE,
} from "../sprites";
import type { GameState, RenderViewport } from "../types";
import { PLASTIC_BRICK_COLORS } from "./worldTerrainRenderer";

const GHOST_DASH_OFFSETS = [6, 12, 18] as const;
const GHOST_DASH_ALPHAS = [0.48, 0.28, 0.14] as const;
const OVERDRIVE_SPARK_COLORS = ['#FFE858', '#78F0FF', '#FF98E0', '#FFFFFF'] as const;

const GHOST_RUNNER_PALETTE: Record<string, string> = {
  K: '#0B3A54',
  H: '#38D8F8',
  h: '#B8FFFF',
  V: '#FFFFFF',
  G: '#FFFFFF',
  F: '#E8FFFF',
  L: '#78FFF0',
  E: '#0B3A54',
  S: '#98F8FF',
  R: '#78FFF0',
  r: '#2498C8',
  T: '#58ECFF',
  t: '#2498C8',
  B: '#1E78A8',
  O: '#98FFF4',
  o: '#2488B8',
};

function drawGhostRunner(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  view: RenderViewport,
): void {
  const ghost = state.activeGhost;
  const sample = state.ghostState;
  if (!ghost || !sample || state.phase === 'title') return;

  const ghostX = Math.round(
    state.player.x + (sample.distanceMeters - state.distance) / 0.085,
  );
  if (ghostX < view.cameraX - 42 || ghostX > view.cameraX + view.width + 42) return;

  const spriteSet =
    ghost.hero === 'custom'
      ? CHARACTER_SPRITES.stride
      : (CHARACTER_SPRITES[ghost.hero] ?? CHARACTER_SPRITES.stride);
  let grid = spriteSet.frames.jump;
  if (sample.ducking) {
    grid = spriteSet.frames.duck;
  } else if (sample.heightAboveGroundPx <= 4) {
    const idx = Math.floor(sample.distanceMeters * 0.8) % spriteSet.frames.run.length;
    grid = spriteSet.frames.run[idx];
  }

  const spriteH = grid.length;
  const spriteW = grid[0].length;
  const anchorX = Math.round(ghostX + state.player.width * 0.5);
  const anchorY = Math.round(sample.feetY);

  ctx.save();
  ctx.globalAlpha = sample.finished ? 0.34 : 0.56;
  // Subtle cyan hologram speedlines when ghost is dashing/grinding
  if (sample.special && !sample.finished) {
    ctx.fillStyle = '#78FFF0';
    ctx.fillRect(anchorX - 20, anchorY - Math.round(spriteH * 0.7), 11, 2);
    ctx.fillRect(anchorX - 24, anchorY - Math.round(spriteH * 0.4), 14, 2);
  }
  drawPixelGrid(
    ctx,
    grid,
    GHOST_RUNNER_PALETTE,
    Math.round(anchorX - spriteW * 0.5),
    Math.round(anchorY - spriteH),
    1,
    false,
  );

  // Subtle "GHOST" pixel tag above head
  ctx.globalAlpha = sample.finished ? 0.5 : 0.85;
  ctx.font = '5px "Press Start 2P", monospace';
  ctx.textAlign = 'center';
  const tagY = Math.round(anchorY - spriteH - 4);
  ctx.fillStyle = '#081C2C';
  ctx.fillText('GHOST', anchorX - 1, tagY);
  ctx.fillText('GHOST', anchorX + 1, tagY);
  ctx.fillText('GHOST', anchorX, tagY - 1);
  ctx.fillText('GHOST', anchorX, tagY + 1);
  ctx.fillStyle = '#78FFF0';
  ctx.fillText('GHOST', anchorX, tagY);
  ctx.restore();
}

function drawPlayer(ctx: CanvasRenderingContext2D, state: GameState, plasticTheme = false): void {
  const p = state.player;
  // Invulnerability blink frame
  if (p.invulnTimer > 0 && !p.koActive && Math.floor(state.elapsed * 20) % 2 === 0 && p.hitFlashTimer <= 0) {
    return;
  }

  // Contact shadow on ground or platform
  if (!p.koActive) {
    const shadowY = p.onPlatform ? p.y : GROUND_Y;
    const altitude = Math.max(0, shadowY - p.y);
    const shadowW = Math.max(6, Math.round(14 - altitude * 0.08));
    ctx.fillStyle = 'rgba(12, 14, 30, 0.45)';
    ctx.fillRect(Math.round(p.x + (p.width - shadowW) * 0.5), Math.round(shadowY - 1), shadowW, 3);
  }

  // Zip-Rail grinding sparks trailing behind boots
  if (p.grinding && !p.koActive) {
    const footX = Math.round(p.x + 2);
    const footY = Math.round(p.y - 1);
    const sparkFrame = Math.floor(state.elapsed * 24);
    for (let si = 0; si < 5; si++) {
      const dist = 3 + ((sparkFrame * 3 + si * 5) % 16);
      const lift = ((si * 3 + sparkFrame) % 7) + 1;
      ctx.fillStyle = si % 3 === 0 ? '#FFFFFF' : si % 2 === 0 ? '#FFE858' : '#78F8FF';
      ctx.fillRect(footX - dist, footY - lift, si % 2 === 0 ? 2 : 1, 2);
    }
    ctx.fillStyle = '#FFE858';
    ctx.fillRect(footX - 3, footY - 1, 10, 2);
  }

  // Select sprite frame synced to distance traveled for the active character
  const spriteSet =
    state.characterId === 'custom' && state.customCharacter
      ? buildCustomSpriteSet(state.customCharacter)
      : state.characterId === 'custom'
        ? CHARACTER_SPRITES.stride
        : (CHARACTER_SPRITES[state.characterId] ?? CHARACTER_SPRITES.stride);
  let grid = spriteSet.frames.jump;
  if (p.isDucking) {
    grid = spriteSet.frames.duck;
  } else if (p.onGround) {
    const idx = Math.floor(p.runCycleDist / 16) % spriteSet.frames.run.length;
    grid = spriteSet.frames.run[idx];
  }

  const spriteH = grid.length;
  const spriteW = grid[0].length;
  const effectivePerk = getEffectiveHeroPerk(state);
  const anchorX = Math.round(p.x + p.width * 0.5);
  const anchorY = Math.round(p.y);

  // Pooled kinetic Hero Afterimage Speed Echoes (Dash, Boost Ring, Vault, Meteor Slam, Flow Overdrive)
  if (!p.koActive) {
    for (let ai = 0; ai < state.afterimages.length; ai++) {
      const ghost = state.afterimages[ai];
      if (!ghost.active || ghost.maxLife <= 0) continue;
      const t = Math.max(0, Math.min(1, ghost.life / ghost.maxLife));
      const gGrid = ghost.ducking ? spriteSet.frames.duck : grid;
      const gw = gGrid[0].length;
      const gh = gGrid.length;
      const gx = Math.round(ghost.x + p.width * 0.5);
      const gy = Math.round(ghost.y);
      ctx.save();
      ctx.globalAlpha = t * 0.38;
      drawPixelGrid(
        ctx,
        gGrid,
        spriteSet.palette,
        Math.round(gx - gw * 0.5),
        Math.round(gy - gh),
        1,
        true,
      );
      ctx.fillStyle = ghost.color;
      ctx.globalAlpha = t * 0.55;
      ctx.fillRect(gx - Math.round(gw * 0.5) - 4, gy - Math.round(gh * 0.58), 6, 2);
      ctx.restore();
    }
  }

  // Air Dash afterimages & electric streaks (drawn behind hero)
  if (p.dashTimer > 0 && !p.koActive) {
    const isVoltDash = effectivePerk === 'volt';
    for (let gi = GHOST_DASH_OFFSETS.length - 1; gi >= 0; gi--) {
      ctx.save();
      ctx.globalAlpha = GHOST_DASH_ALPHAS[gi];
      drawPixelGrid(
        ctx,
        grid,
        spriteSet.palette,
        Math.round(anchorX - spriteW * 0.5 - GHOST_DASH_OFFSETS[gi]),
        Math.round(anchorY - spriteH),
        1,
        true,
      );
      ctx.restore();
    }
    ctx.fillStyle = isVoltDash ? '#FFE848' : '#78F0FF';
    ctx.fillRect(anchorX - 24, anchorY - Math.round(spriteH * 0.72), 14, 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(anchorX - 28, anchorY - Math.round(spriteH * 0.44), 18, 2);
    ctx.fillStyle = isVoltDash ? '#58E8FF' : '#48A8FF';
    ctx.fillRect(anchorX - 20, anchorY - Math.round(spriteH * 0.2), 12, 2);
  }

  // Shadow Ninja Smoke Dash purple aura & trailing puffs
  if (p.smokeDashTimer > 0 && !p.koActive) {
    const smokeRatio = Math.min(1, p.smokeDashTimer / NINJA_SMOKE_DASH_DURATION);
    ctx.save();
    ctx.globalAlpha = 0.25 + smokeRatio * 0.5;
    ctx.fillStyle = '#7828B8';
    ctx.fillRect(anchorX - 13, anchorY - spriteH - 1, 26, spriteH + 2);
    ctx.fillStyle = '#C858FF';
    for (let si = 0; si < 4; si++) {
      const sx = anchorX - 10 - si * 6;
      const sy = anchorY - 4 - ((si * 5 + Math.floor(state.elapsed * 24)) % Math.max(6, spriteH - 2));
      ctx.fillRect(sx, sy, 5 - (si % 2), 4);
    }
    ctx.fillStyle = '#E8B8FF';
    ctx.fillRect(anchorX - 16, anchorY - Math.round(spriteH * 0.6), 9, 2);
    ctx.restore();
  }

  ctx.save();
  ctx.translate(anchorX, anchorY);
  if (p.koActive) {
    ctx.translate(0, -spriteH * 0.5);
    ctx.rotate(p.koRot);
    ctx.translate(0, spriteH * 0.5);
  } else if (p.emoteTimer > 0 && p.activeEmote === 'backflip') {
    const progress = Math.max(0, Math.min(1, 1 - p.emoteTimer / 0.9));
    ctx.translate(0, -spriteH * 0.5);
    ctx.rotate(-progress * Math.PI * 2);
    ctx.translate(0, spriteH * 0.5);
  } else if (Math.abs(p.tiltAngle) > 0.015) {
    const clampedTilt = Math.max(-0.18, Math.min(0.22, p.tiltAngle * 0.55));
    ctx.translate(0, -spriteH * 0.35);
    ctx.rotate(clampedTilt);
    ctx.translate(0, spriteH * 0.35);
  }
  ctx.scale(p.scaleX, p.scaleY);

  // Crisp pixel sparks trailing boots during Apex Flow Overdrive or Slide-Jump Vault (no radial circle!)
  if (!p.koActive && (state.flowOverdriveTimer > 0 || p.vaultBoostTimer > 0)) {
    const isFlow = state.flowOverdriveTimer > 0;
    const sparkCol = isFlow ? '#FFE05C' : '#78F0FF';
    const f = Math.floor(state.elapsed * 18);
    for (let si = 0; si < 3; si++) {
      const sx = -9 - ((f * 2 + si * 4) % 9);
      const sy = -3 - ((si * 6 + f) % Math.max(8, spriteH - 4));
      ctx.fillStyle = si === 0 ? '#FFFFFF' : sparkCol;
      ctx.fillRect(sx, sy, si === 0 ? 2 : 1, 1);
    }
  }

  // Astro Bot low-G glide thruster plumes beneath boots
  if (
    effectivePerk === 'astro' &&
    !p.onGround &&
    !p.koActive &&
    p.vy > 0 &&
    p.vy <= ASTRO_GLIDE_MAX_FALL + 18
  ) {
    const flicker = 4 + (Math.floor(state.elapsed * 28) % 3);
    ctx.fillStyle = 'rgba(72, 240, 255, 0.35)';
    ctx.fillRect(-9, -1, 18, 3);
    ctx.fillStyle = '#48F0FF';
    ctx.fillRect(-6, 0, 4, flicker);
    ctx.fillRect(2, 0, 4, flicker);
    ctx.fillStyle = '#FFF8C0';
    ctx.fillRect(-5, 0, 2, Math.max(2, flicker - 2));
    ctx.fillRect(3, 0, 2, Math.max(2, flicker - 2));
  }

  // Equipped Cape / Jetpack / Angel Wings (drawn behind hero)
  if (state.capeId !== 'none' && !p.koActive) {
    const flutter = Math.round(Math.sin(state.elapsed * 16) * 1.5);
    const backX = -spriteW * 0.5 - 1;
    const bodyY = -spriteH + (p.isDucking ? 3 : 6);
    if (state.capeId === 'hero') {
      ctx.fillStyle = '#141224';
      ctx.fillRect(backX - 6, bodyY - 1 + flutter, 8, 9);
      ctx.fillStyle = '#E83044';
      ctx.fillRect(backX - 5, bodyY + flutter, 6, 7);
      ctx.fillStyle = '#FF7888';
      ctx.fillRect(backX - 4, bodyY + flutter, 4, 2);
    } else if (state.capeId === 'jetpack') {
      ctx.fillStyle = '#141224';
      ctx.fillRect(backX - 4, bodyY, 6, 9);
      ctx.fillStyle = '#B8C8E0';
      ctx.fillRect(backX - 3, bodyY + 1, 4, 7);
      ctx.fillStyle = '#E84048';
      ctx.fillRect(backX - 3, bodyY + 2, 4, 2);
      if (!p.onGround || p.turboDashTimer > 0) {
        const flameH = 4 + (Math.floor(state.elapsed * 24) % 3);
        ctx.fillStyle = '#FF9820';
        ctx.fillRect(backX - 3, bodyY + 9, 4, flameH);
        ctx.fillStyle = '#FFF8A8';
        ctx.fillRect(backX - 2, bodyY + 9, 2, Math.max(2, flameH - 2));
      }
    } else if (state.capeId === 'wings') {
      const flap = p.onGround ? flutter : Math.round(Math.sin(state.elapsed * 24) * 3);
      ctx.fillStyle = '#141224';
      ctx.fillRect(backX - 7, bodyY - 3 + flap, 9, 8);
      ctx.fillStyle = '#FFFDF5';
      ctx.fillRect(backX - 6, bodyY - 2 + flap, 7, 6);
      ctx.fillStyle = '#FFE068';
      ctx.fillRect(backX - 5, bodyY - 1 + flap, 5, 2);
    }
  }

  drawPixelGrid(
    ctx,
    grid,
    spriteSet.palette,
    -spriteW * 0.5,
    -spriteH,
    1,
    p.hitFlashTimer > 0,
  );

  // Plastic Mode: iconic LEGO minifigure head stud & glossy ABS specular shine
  if (plasticTheme && !p.koActive) {
    const headTopY = -spriteH;
    // Glossy molded plastic catch-light on helmet/torso
    ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
    ctx.fillRect(-3, headTopY + 2, 3, 1);
    ctx.fillRect(-3, headTopY + 3, 1, 2);
    ctx.fillRect(-2, headTopY + Math.min(10, Math.floor(spriteH * 0.45)), 2, 1);
    if (state.hatId === 'none' || state.hatId === 'visor' || state.hatId === 'halo') {
      // Classic cylindrical yellow minifigure stud atop head
      ctx.fillStyle = '#121324';
      ctx.fillRect(-3, headTopY - 3, 6, 3);
      ctx.fillStyle = '#FFD618';
      ctx.fillRect(-2, headTopY - 2, 4, 2);
      ctx.fillStyle = '#FFF8C0';
      ctx.fillRect(-2, headTopY - 2, 2, 1);
    }
  }

  // Equipped Hat / Headgear (anchored cleanly to hero head)
  if (state.hatId !== 'none' && !p.koActive) {
    const headTopY = -spriteH;
    if (state.hatId === 'crown') {
      ctx.fillStyle = '#141224';
      ctx.fillRect(-5, headTopY - 4, 10, 5);
      ctx.fillStyle = '#FFE048';
      ctx.fillRect(-4, headTopY - 3, 2, 3);
      ctx.fillRect(-1, headTopY - 4, 2, 4);
      ctx.fillRect(2, headTopY - 3, 2, 3);
      ctx.fillRect(-4, headTopY - 1, 8, 2);
      ctx.fillStyle = '#FF3858';
      ctx.fillRect(-1, headTopY - 1, 2, 1);
    } else if (state.hatId === 'wizard') {
      ctx.fillStyle = '#141224';
      ctx.fillRect(-6, headTopY - 1, 12, 3);
      ctx.fillRect(-4, headTopY - 4, 8, 4);
      ctx.fillRect(-2, headTopY - 7, 4, 3);
      ctx.fillStyle = '#5844C8';
      ctx.fillRect(-5, headTopY, 10, 1);
      ctx.fillRect(-3, headTopY - 3, 6, 3);
      ctx.fillRect(-1, headTopY - 6, 2, 3);
      ctx.fillStyle = '#FFE05C';
      ctx.fillRect(-3, headTopY - 1, 6, 1);
    } else if (state.hatId === 'santa') {
      ctx.fillStyle = '#141224';
      ctx.fillRect(-5, headTopY - 4, 10, 5);
      ctx.fillStyle = '#E8283C';
      ctx.fillRect(-4, headTopY - 3, 7, 3);
      ctx.fillRect(-2, headTopY - 4, 4, 1);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(-4, headTopY - 1, 8, 2);
      ctx.fillRect(3, headTopY - 2, 2, 2);
    } else if (state.hatId === 'visor') {
      const eyeY = headTopY + (p.isDucking ? 3 : 4);
      ctx.fillStyle = '#121324';
      ctx.fillRect(-2, eyeY - 1, 8, 4);
      ctx.fillStyle = '#48F0FF';
      ctx.fillRect(-1, eyeY, 6, 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(3, eyeY, 2, 1);
    } else if (state.hatId === 'halo') {
      const bob = Math.round(Math.sin(state.elapsed * 6));
      ctx.fillStyle = '#FFE848';
      ctx.fillRect(-4, headTopY - 5 + bob, 8, 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(-2, headTopY - 5 + bob, 4, 1);
    }
  }
  ctx.restore();

  // Golden electric aura when Turbo Dash is active
  if (p.turboDashTimer > 0 && !p.koActive) {
    const cx = Math.round(p.x + p.width * 0.5);
    const cy = Math.round(p.y - p.height * 0.5);
    ctx.fillStyle = 'rgba(255, 232, 72, 0.28)';
    ctx.fillRect(cx - 14, cy - 13, 28, 26);
    ctx.fillStyle = '#FFF8C0';
    ctx.fillRect(cx - 18, cy - 6, 8, 2);
    ctx.fillRect(cx - 22, cy + 2, 10, 2);
  }

  // Orbiting Star Shield barrier (diegetic on-character visual)
  if (p.shieldActive && !p.koActive) {
    const cx = Math.round(p.x + p.width * 0.5);
    const cy = Math.round(p.y - p.height * 0.5);
    const r = 16;
    ctx.fillStyle = 'rgba(88, 216, 255, 0.22)';
    ctx.fillRect(cx - r + 2, cy - r + 2, (r - 2) * 2, (r - 2) * 2);
    for (let i = 0; i < 4; i++) {
      const a = state.elapsed * 5 + (i * Math.PI) / 2;
      const sx = Math.round(cx + Math.cos(a) * r) - 1;
      const sy = Math.round(cy + Math.sin(a) * r) - 1;
      ctx.fillStyle = i % 2 === 0 ? '#FFFFFF' : '#58D8FF';
      ctx.fillRect(sx, sy, 3, 3);
    }
  }

  // Magnet field pixel arcs
  if (p.magnetTimer > 0 && !p.koActive) {
    const cx = Math.round(p.x + p.width * 0.5);
    const cy = Math.round(p.y - p.height * 0.5);
    const pulse = 18 + Math.round(Math.sin(state.elapsed * 12) * 3);
    ctx.fillStyle = 'rgba(255, 144, 216, 0.55)';
    ctx.fillRect(cx - pulse, cy - 2, 2, 4);
    ctx.fillRect(cx + pulse - 2, cy - 2, 2, 4);
    ctx.fillRect(cx - 2, cy - pulse, 4, 2);
  }

  // Ground Slam / Zero-G Thrusters expanding shockwave ring
  if (p.slamShockwaveTimer > 0) {
    const progress = Math.max(0, Math.min(1, 1 - p.slamShockwaveTimer / 0.28));
    const maxR = Math.max(24, p.slamShockwaveRadius || 46);
    const r = Math.round(8 + progress * maxR);
    const cx = Math.round(p.x + p.width * 0.5);
    const cy = Math.round(p.y - 2);
    ctx.save();
    ctx.globalAlpha = Math.max(0.15, 1 - progress * 0.85);
    // Horizontal ground impact wave + twin vertical shock crests
    ctx.fillStyle = '#FF9828';
    ctx.fillRect(cx - r, cy - 2, r * 2, 4);
    ctx.fillStyle = '#FFE858';
    ctx.fillRect(cx - r, cy - 6, 4, 8);
    ctx.fillRect(cx + r - 4, cy - 6, 4, 8);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(cx - r + 1, cy - 8, 2, 5);
    ctx.fillRect(cx + r - 3, cy - 8, 2, 5);
    // Upper expanding shockwave arc pixels
    const arcH = Math.max(4, Math.round(14 * (1 - progress * 0.5)));
    ctx.fillStyle = '#FFE05C';
    ctx.fillRect(cx - Math.round(r * 0.72), cy - arcH, Math.round(r * 1.44), 2);
    ctx.restore();
  }

  // Volt Spark / Chain Lightning jagged 8-bit lightning arc to target
  if (state.voltArcTimer > 0) {
    const startX = Math.round(p.x + p.width * 0.5);
    const startY = Math.round(p.y - p.height * 0.5);
    const endX = Math.round(state.voltArcTargetX);
    const endY = Math.round(state.voltArcTargetY);
    const segments = 6;
    const jitterSeed = Math.floor(state.elapsed * 45);
    ctx.save();
    for (let pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = pass === 0 ? '#58E8FF' : '#FFFFFF';
      ctx.lineWidth = pass === 0 ? 3 : 1;
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      for (let s = 1; s < segments; s++) {
        const t = s / segments;
        const j = ((s * 17 + jitterSeed * 13) % 11) - 5;
        const px = Math.round(startX + (endX - startX) * t);
        const py = Math.round(startY + (endY - startY) * t + j);
        ctx.lineTo(px, py);
      }
      ctx.lineTo(endX, endY);
      ctx.stroke();
    }
    // Electric impact burst at target
    ctx.fillStyle = '#FFE848';
    ctx.fillRect(endX - 4, endY - 4, 8, 8);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(endX - 2, endY - 2, 4, 4);
    ctx.restore();
  }

  // Hero Victory Emote visual flair (salute, sparkle, crownFlash; backflip handled in transform)
  if (p.emoteTimer > 0 && p.activeEmote && !p.koActive) {
    const cx = Math.round(p.x + p.width * 0.5);
    const topY = Math.round(p.y - p.height);
    const ratio = Math.min(1, p.emoteTimer / 0.9);
    if (p.activeEmote === 'salute') {
      const rise = Math.round((1 - ratio) * 8);
      ctx.fillStyle = '#FFE858';
      ctx.fillRect(cx + 3, topY - 6 - rise, 5, 1);
      ctx.fillRect(cx + 5, topY - 8 - rise, 1, 5);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(cx + 5, topY - 6 - rise, 1, 1);
    } else if (p.activeEmote === 'sparkle') {
      for (let si = 0; si < 6; si++) {
        const ang = state.elapsed * 9 + (si * Math.PI) / 3;
        const rad = 11 + (si % 2) * 5;
        const sx = Math.round(cx + Math.cos(ang) * rad);
        const sy = Math.round(topY + p.height * 0.4 + Math.sin(ang) * rad);
        ctx.fillStyle = OVERDRIVE_SPARK_COLORS[si % OVERDRIVE_SPARK_COLORS.length];
        ctx.fillRect(sx - 1, sy, 3, 1);
        ctx.fillRect(sx, sy - 1, 1, 3);
      }
    } else if (p.activeEmote === 'crownFlash') {
      const bob = Math.round(Math.sin(state.elapsed * 14) * 2);
      const cy = topY - 11 + bob;
      ctx.save();
      ctx.globalAlpha = 0.28 + ratio * 0.45;
      ctx.fillStyle = '#FFE858';
      ctx.fillRect(cx - 2, cy - 10, 4, 12);
      ctx.restore();
      ctx.fillStyle = '#141224';
      ctx.fillRect(cx - 6, cy - 1, 12, 7);
      ctx.fillStyle = '#FFE048';
      ctx.fillRect(cx - 5, cy + 1, 2, 4);
      ctx.fillRect(cx - 1, cy, 2, 5);
      ctx.fillRect(cx + 3, cy + 1, 2, 4);
      ctx.fillRect(cx - 5, cy + 3, 10, 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(cx - 1, cy + 1, 2, 1);
    }
  }
}

function drawPet(ctx: CanvasRenderingContext2D, state: GameState): void {
  if (state.petId === 'none' || state.player.koActive) return;
  const p = state.player;
  if (state.petId === 'fox') {
    const hop = Math.abs(Math.sin(state.elapsed * 11)) * 4;
    const fx = Math.round(p.x - 16);
    const fy = Math.round(GROUND_Y - 9 - hop);
    ctx.fillStyle = 'rgba(12, 14, 30, 0.35)';
    ctx.fillRect(fx + 1, GROUND_Y - 1, 8, 2);
    drawPixelGrid(ctx, PET_FOX_SPRITE, PET_FOX_PALETTE, fx, fy, 1, false);
  } else if (state.petId === 'owl') {
    const hover = Math.sin(state.elapsed * 6.5) * 3.5;
    const ox = Math.round(p.x - 15);
    const oy = Math.round(p.y - p.height - 10 + hover);
    drawPixelGrid(ctx, PET_OWL_SPRITE, PET_OWL_PALETTE, ox, oy, 1, false);
  } else if (state.petId === 'dragon') {
    const hover = Math.sin(state.elapsed * 7.5) * 4;
    const dx = Math.round(p.x - 17);
    const dy = Math.round(p.y - p.height - 7 + hover);
    if (state.petActionTimer < 2.2) {
      ctx.fillStyle = 'rgba(255, 168, 48, 0.45)';
      ctx.fillRect(dx + 8, dy + 2, 4, 4);
    }
    drawPixelGrid(ctx, PET_DRAGON_SPRITE, PET_DRAGON_PALETTE, dx, dy, 1, false);
  } else if (state.petId === 'reindeer') {
    const hover = Math.sin(state.elapsed * 6.8) * 3.5;
    const rx = Math.round(p.x - 17);
    const ry = Math.round(p.y - p.height - 8 + hover);
    // Glowing red nose pulse!
    if (Math.floor(state.elapsed * 8) % 2 === 0) {
      ctx.fillStyle = 'rgba(255, 48, 64, 0.55)';
      ctx.fillRect(rx + 10, ry + 4, 4, 4);
    }
    drawPixelGrid(ctx, PET_REINDEER_SPRITE, PET_REINDEER_PALETTE, rx, ry, 1, false);
  } else if (state.petId === 'cyberCat') {
    const hop = Math.abs(Math.sin(state.elapsed * 12)) * 3.5;
    const cx = Math.round(p.x - 16);
    const cy = Math.round(GROUND_Y - 9 - hop);
    ctx.fillStyle = 'rgba(12, 14, 30, 0.35)';
    ctx.fillRect(cx + 1, GROUND_Y - 1, 8, 2);
    // Neon cyan parry-ready aura when Cyber Cat's orb parry is charged
    if (state.petActionTimer < 2.4) {
      ctx.fillStyle = 'rgba(88, 240, 255, 0.35)';
      ctx.fillRect(cx - 2, cy - 2, 14, 13);
      if (Math.floor(state.elapsed * 12) % 2 === 0) {
        ctx.fillStyle = '#FF48C8';
        ctx.fillRect(cx + 10, cy + 2, 2, 4);
      }
    }
    drawPixelGrid(ctx, PET_CYBER_CAT_SPRITE, PET_CYBER_CAT_PALETTE, cx, cy, 1, false);
  } else if (state.petId === 'phoenix') {
    const hover = Math.sin(state.elapsed * 7.2) * 4;
    const px = Math.round(p.x - 16);
    const py = Math.round(p.y - p.height - 10 + hover);
    // Radiant flame-orb glow & orbiting ember
    const glowReady = state.petActionTimer < 2.6;
    ctx.fillStyle = glowReady ? 'rgba(255, 168, 48, 0.42)' : 'rgba(255, 104, 40, 0.24)';
    ctx.fillRect(px - 2, py - 2, 14, 13);
    const orbAngle = state.elapsed * 8;
    const ox = Math.round(px + 5 + Math.cos(orbAngle) * 7);
    const oy = Math.round(py + 4 + Math.sin(orbAngle) * 5);
    ctx.fillStyle = '#FFE858';
    ctx.fillRect(ox, oy, 2, 2);
    drawPixelGrid(ctx, PET_PHOENIX_SPRITE, PET_PHOENIX_PALETTE, px, py, 1, false);
  }
}

function drawParticlesAndPopups(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  view: RenderViewport,
  plasticTheme = false,
): void {
  for (let i = 0; i < MAX_PARTICLES; i++) {
    const pt = state.particles[i];
    if (!pt.active) continue;
    const rx = Math.round(pt.x);
    const ry = Math.round(pt.y);
    if (plasticTheme) {
      const sz = Math.max(2, Math.round(pt.size));
      ctx.fillStyle = '#141828';
      ctx.fillRect(rx - 1, ry - 1, sz + 2, sz + 2);
      ctx.fillStyle = pt.color;
      ctx.fillRect(rx, ry, sz, sz);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.fillRect(rx, ry, Math.max(1, sz - 1), 1);
    } else {
      ctx.fillStyle = pt.color;
      ctx.fillRect(rx, ry, pt.size, pt.size);
    }
  }

  const prevTextAlign = ctx.textAlign;
  ctx.font = '7px "Press Start 2P", monospace';
  ctx.textAlign = 'center';
  floatingTextPlacedYs.length = 0;
  for (let i = 0; i < MAX_FLOATING_TEXTS; i++) {
    const ft = state.floatingTexts[i];
    if (!ft.active) continue;
    const halfW = Math.ceil(ctx.measureText(ft.text).width * 0.5) + 6;
    const minTextX = view.cameraX + halfW;
    const maxTextX = view.cameraX + view.width - halfW;
    const rawX = ft.x === VIRTUAL_WIDTH * 0.5 ? view.cameraX + view.width * 0.5 : ft.x;
    const x =
      minTextX <= maxTextX
        ? Math.round(Math.min(maxTextX, Math.max(minTextX, rawX)))
        : Math.round(view.cameraX + view.width * 0.5);
    let y = Math.round(ft.y);
    for (let j = 0; j < floatingTextPlacedYs.length; j++) {
      if (Math.abs(y - floatingTextPlacedYs[j]) < 10) {
        y = floatingTextPlacedYs[j] - 10;
      }
    }
    floatingTextPlacedYs.push(y);
    ctx.fillStyle = '#0D1022';
    ctx.fillText(ft.text, x - 1, y);
    ctx.fillText(ft.text, x + 1, y);
    ctx.fillText(ft.text, x, y - 1);
    ctx.fillText(ft.text, x, y + 1);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, x, y);
  }
  ctx.textAlign = prevTextAlign;
}

const floatingTextPlacedYs: number[] = [];


/**
 * Draws crisp rigid-body rotating pixel debris shards, droplets, and sparks
 * (or tumbling glossy loose LEGO bricks with studs in Plastic Mode!).
 */
export function drawPixelDebris(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  plasticTheme = false,
): void {
  for (let i = 0; i < state.debris.length; i++) {
    const d = state.debris[i];
    if (!d.active) continue;
    const alpha = Math.max(0, Math.min(1, d.life / d.maxLife));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(Math.round(d.x), Math.round(d.y));
    ctx.rotate(d.rotation);
    if (plasticTheme) {
      const [body, hi, sh] = PLASTIC_BRICK_COLORS[i % PLASTIC_BRICK_COLORS.length];
      const bw = d.shape === "spark" ? 4 : 6;
      const bh = 4;
      const hx = -Math.floor(bw / 2);
      const hy = -Math.floor(bh / 2);
      // Tiny top stud on flying plastic brick
      ctx.fillStyle = sh;
      ctx.fillRect(hx + 1, hy - 2, bw - 2, 2);
      ctx.fillStyle = body;
      ctx.fillRect(hx + 2, hy - 1, Math.max(1, bw - 4), 1);
      // Brick body with glossy top specular edge
      ctx.fillStyle = sh;
      ctx.fillRect(hx - 1, hy - 1, bw + 2, bh + 2);
      ctx.fillStyle = body;
      ctx.fillRect(hx, hy, bw, bh);
      ctx.fillStyle = hi;
      ctx.fillRect(hx, hy, bw - 1, 1);
    } else {
      ctx.fillStyle = d.color;
      const s = Math.max(2, Math.round(d.size * 0.75));
      ctx.fillRect(-Math.floor(s / 2), -Math.floor(s / 2), s, d.shape === "spark" ? 1 : s);
    }
    ctx.restore();
  }
}

export { drawGhostRunner, drawPlayer, drawPet, drawParticlesAndPopups };
