import { BIOMES, LEVEL_NAMES } from './constants';
import { buildCustomSpriteSet } from './creator';
import { getRelicDef } from './relics';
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
  type CharacterSpriteSet,
} from './sprites';
import {
  CHRISTMAS_BIOME_PALETTE,
  NEON_BIOME_PALETTE,
  PLASTIC_BIOME_PALETTE,
  WINTER_BIOME_PALETTE,
} from './weather';
import type {
  CapeId,
  CharacterId,
  CustomCharacterConfig,
  HatId,
  PetId,
  RunSnapshot,
} from './types';

export interface RunCardData {
  summary: RunSnapshot;
  characterId: CharacterId;
  customCharacter?: CustomCharacterConfig;
  hatId: HatId;
  capeId: CapeId;
  petId: PetId;
  dateLabel?: string;
}

export type CardRarity = 'COMMON' | 'RARE' | 'EPIC' | 'LEGENDARY';

export interface RunCardBadges {
  odysseyCrown: boolean;
  odysseyStageLabel: string | null;
  odysseyStarsText: string | null;
  ghostVictoryLabel: string | null;
}

export function getRunCardBadges(summary: RunSnapshot): RunCardBadges {
  const odysseyCrown = Boolean(summary.omegaDefeated);
  const stageNum =
    summary.odysseyStage ?? (summary.gameMode === 'odyssey' ? summary.level : undefined);
  const odysseyStageLabel =
    stageNum !== undefined
      ? `${summary.odysseyRemix ? 'ODYSSEY+ STG ' : 'ODYSSEY STG '}${stageNum}`
      : null;
  let odysseyStarsText: string | null = null;
  if (stageNum !== undefined) {
    const earned = Math.max(0, Math.min(3, Math.round(summary.odysseyStarsEarned ?? 0)));
    odysseyStarsText = Array.from({ length: 3 }, (_, i) => (i < earned ? '★' : '☆')).join(' ');
  }
  const ghostVictoryLabel = summary.ghostBeaten ? 'GHOST BEATEN!' : null;
  return {
    odysseyCrown,
    odysseyStageLabel,
    odysseyStarsText,
    ghostVictoryLabel,
  };
}

export function getCardRarity(summary: RunSnapshot): {
  rarity: CardRarity;
  borderOuter: string;
  borderInner: string;
  accent: string;
  glow: string;
} {
  if (
    summary.omegaDefeated ||
    (summary.odysseyStarsEarned ?? 0) >= 3 ||
    summary.score >= 10000 ||
    summary.bossesDefeated >= 2 ||
    (summary.gameMode === 'hardcore' && summary.score >= 2500)
  ) {
    return {
      rarity: 'LEGENDARY',
      borderOuter: '#FFE05C',
      borderInner: '#FF9828',
      accent: '#FFE878',
      glow: 'rgba(255, 224, 92, 0.35)',
    };
  }
  if (summary.score >= 4000 || summary.bossesDefeated >= 1 || summary.isNewBest || summary.odysseyCleared) {
    return {
      rarity: 'EPIC',
      borderOuter: '#C878FF',
      borderInner: '#7848E8',
      accent: '#E8A8FF',
      glow: 'rgba(200, 120, 255, 0.3)',
    };
  }
  if (summary.score >= 1200 || summary.level >= 2) {
    return {
      rarity: 'RARE',
      borderOuter: '#58E8FF',
      borderInner: '#2888D8',
      accent: '#98F4FF',
      glow: 'rgba(88, 232, 255, 0.25)',
    };
  }
  return {
    rarity: 'COMMON',
    borderOuter: '#98A8D8',
    borderInner: '#485888',
    accent: '#D8E2FF',
    glow: 'rgba(152, 168, 216, 0.2)',
  };
}

function drawCardHeroExtras(
  ctx: CanvasRenderingContext2D,
  hatId: HatId,
  capeId: CapeId,
  anchorX: number,
  anchorY: number,
  spriteW: number,
  spriteH: number,
  scale: number,
): void {
  const s = scale;
  const backX = anchorX - (spriteW * s) / 2 - s;
  const bodyY = anchorY - spriteH * s + 6 * s;

  // Back accessory (Cape / Jetpack / Wings)
  if (capeId === 'hero') {
    ctx.fillStyle = '#141224';
    ctx.fillRect(backX - 6 * s, bodyY - s, 8 * s, 9 * s);
    ctx.fillStyle = '#E83044';
    ctx.fillRect(backX - 5 * s, bodyY, 6 * s, 7 * s);
    ctx.fillStyle = '#FF7888';
    ctx.fillRect(backX - 4 * s, bodyY, 4 * s, 2 * s);
  } else if (capeId === 'jetpack') {
    ctx.fillStyle = '#141224';
    ctx.fillRect(backX - 4 * s, bodyY, 6 * s, 9 * s);
    ctx.fillStyle = '#B8C8E0';
    ctx.fillRect(backX - 3 * s, bodyY + s, 4 * s, 7 * s);
    ctx.fillStyle = '#E84048';
    ctx.fillRect(backX - 3 * s, bodyY + 2 * s, 4 * s, 2 * s);
    ctx.fillStyle = '#FF9820';
    ctx.fillRect(backX - 3 * s, bodyY + 9 * s, 4 * s, 4 * s);
    ctx.fillStyle = '#FFF8A8';
    ctx.fillRect(backX - 2 * s, bodyY + 9 * s, 2 * s, 2 * s);
  } else if (capeId === 'wings') {
    ctx.fillStyle = '#141224';
    ctx.fillRect(backX - 7 * s, bodyY - 3 * s, 9 * s, 8 * s);
    ctx.fillStyle = '#FFFDF5';
    ctx.fillRect(backX - 6 * s, bodyY - 2 * s, 7 * s, 6 * s);
    ctx.fillStyle = '#FFE068';
    ctx.fillRect(backX - 5 * s, bodyY - s, 5 * s, 2 * s);
  }

  // Hat / Headgear
  const headTopY = anchorY - spriteH * s;
  if (hatId === 'crown') {
    ctx.fillStyle = '#141224';
    ctx.fillRect(anchorX - 5 * s, headTopY - 4 * s, 10 * s, 5 * s);
    ctx.fillStyle = '#FFE048';
    ctx.fillRect(anchorX - 4 * s, headTopY - 3 * s, 2 * s, 3 * s);
    ctx.fillRect(anchorX - 1 * s, headTopY - 4 * s, 2 * s, 4 * s);
    ctx.fillRect(anchorX + 2 * s, headTopY - 3 * s, 2 * s, 3 * s);
    ctx.fillRect(anchorX - 4 * s, headTopY - 1 * s, 8 * s, 2 * s);
    ctx.fillStyle = '#FF3858';
    ctx.fillRect(anchorX - 1 * s, headTopY - 1 * s, 2 * s, 1 * s);
  } else if (hatId === 'wizard') {
    ctx.fillStyle = '#141224';
    ctx.fillRect(anchorX - 6 * s, headTopY - 1 * s, 12 * s, 3 * s);
    ctx.fillRect(anchorX - 4 * s, headTopY - 4 * s, 8 * s, 4 * s);
    ctx.fillRect(anchorX - 2 * s, headTopY - 7 * s, 4 * s, 3 * s);
    ctx.fillStyle = '#5844C8';
    ctx.fillRect(anchorX - 5 * s, headTopY, 10 * s, 1 * s);
    ctx.fillRect(anchorX - 3 * s, headTopY - 3 * s, 6 * s, 3 * s);
    ctx.fillRect(anchorX - 1 * s, headTopY - 6 * s, 2 * s, 3 * s);
    ctx.fillStyle = '#FFE05C';
    ctx.fillRect(anchorX - 3 * s, headTopY - 1 * s, 6 * s, 1 * s);
  } else if (hatId === 'santa') {
    ctx.fillStyle = '#141224';
    ctx.fillRect(anchorX - 5 * s, headTopY - 4 * s, 10 * s, 5 * s);
    ctx.fillStyle = '#E8283C';
    ctx.fillRect(anchorX - 4 * s, headTopY - 3 * s, 7 * s, 3 * s);
    ctx.fillRect(anchorX - 2 * s, headTopY - 4 * s, 4 * s, 1 * s);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(anchorX - 4 * s, headTopY - 1 * s, 8 * s, 2 * s);
    ctx.fillRect(anchorX + 3 * s, headTopY - 2 * s, 2 * s, 2 * s);
  } else if (hatId === 'visor') {
    const eyeY = headTopY + 4 * s;
    ctx.fillStyle = '#121324';
    ctx.fillRect(anchorX - 2 * s, eyeY - 1 * s, 8 * s, 4 * s);
    ctx.fillStyle = '#48F0FF';
    ctx.fillRect(anchorX - 1 * s, eyeY, 6 * s, 2 * s);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(anchorX + 3 * s, eyeY, 2 * s, 1 * s);
  } else if (hatId === 'halo') {
    ctx.fillStyle = '#FFE848';
    ctx.fillRect(anchorX - 4 * s, headTopY - 5 * s, 8 * s, 2 * s);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(anchorX - 2 * s, headTopY - 5 * s, 4 * s, 1 * s);
  }
}

export function renderRunCardToCanvas(
  canvas: HTMLCanvasElement,
  data: RunCardData,
): void {
  const W = 640;
  const H = 900;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.imageSmoothingEnabled = false;
  const { summary, characterId, customCharacter, hatId, capeId, petId } = data;
  const rarityInfo = getCardRarity(summary);
  const biome =
    summary.visualTheme === 'plastic'
      ? PLASTIC_BIOME_PALETTE
      : summary.visualTheme === 'winter'
        ? WINTER_BIOME_PALETTE
        : summary.visualTheme === 'neon'
          ? NEON_BIOME_PALETTE
          : summary.christmasTheme || summary.visualTheme === 'christmas'
            ? CHRISTMAS_BIOME_PALETTE
            : (BIOMES[Math.max(0, summary.zoneIndex) % BIOMES.length] ?? BIOMES[0]);
  const levelName = LEVEL_NAMES[Math.max(0, summary.level - 1) % LEVEL_NAMES.length];

  // 1. Outer trading card base & holographic pixel border
  ctx.fillStyle = '#0D1022';
  ctx.fillRect(0, 0, W, H);

  // Outer rarity border (thick 8-bit beveled frame)
  ctx.fillStyle = rarityInfo.borderOuter;
  ctx.fillRect(12, 12, W - 24, H - 24);
  ctx.fillStyle = '#111428';
  ctx.fillRect(22, 22, W - 44, H - 44);
  ctx.fillStyle = rarityInfo.borderInner;
  ctx.fillRect(28, 28, W - 56, H - 56);
  ctx.fillStyle = '#141932';
  ctx.fillRect(34, 34, W - 68, H - 68);

  // Corner pixel rivets
  const corners = [
    [18, 18],
    [W - 34, 18],
    [18, H - 34],
    [W - 34, H - 34],
  ];
  for (const [cx, cy] of corners) {
    ctx.fillStyle = '#111428';
    ctx.fillRect(cx, cy, 16, 16);
    ctx.fillStyle = rarityInfo.accent;
    ctx.fillRect(cx + 4, cy + 4, 8, 8);
  }

  // 2. Top Card Header (Brand + Rarity + Mode)
  ctx.font = 'bold 24px "Press Start 2P", monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0B0D1A';
  ctx.fillText('PIXEL STRIDE', 54, 88);
  ctx.fillStyle = '#FFE05C';
  ctx.fillText('PIXEL STRIDE', 50, 84);

  // Rarity pill top-right
  ctx.fillStyle = rarityInfo.borderInner;
  ctx.fillRect(W - 210, 56, 158, 34);
  ctx.strokeStyle = rarityInfo.borderOuter;
  ctx.lineWidth = 3;
  ctx.strokeRect(W - 210, 56, 158, 34);
  ctx.font = 'bold 12px "Press Start 2P", monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(rarityInfo.rarity, W - 131, 79);

  // Sub-header bar: Mode + New Best tag
  const badges = getRunCardBadges(summary);
  const modeLabel =
    summary.gameMode === 'odyssey'
      ? (badges.odysseyStageLabel ?? 'ODYSSEY MODE')
      : summary.gameMode === 'hardcore'
        ? 'HARDCORE 2X'
        : summary.gameMode === 'bossRush'
          ? 'BOSS RUSH'
          : summary.gameMode === 'daily'
            ? 'DAILY SEED'
            : 'ENDLESS MODE';
  ctx.font = 'bold 12px "Press Start 2P", monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle =
    summary.gameMode === 'odyssey'
      ? '#FFE05C'
      : summary.gameMode === 'hardcore'
        ? '#FF6880'
        : '#78E8FF';
  ctx.fillText(modeLabel, 52, 114);

  if (summary.isNewBest) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#78F0A8';
    ctx.fillText('★ NEW HIGH SCORE ★', W - 52, 114);
  } else if (badges.odysseyStarsText) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#FFE05C';
    ctx.fillText(badges.odysseyStarsText, W - 52, 114);
  }

  // 3. Central Pixel-Art Illustration Window (Trading Card Artwork)
  const artX = 50;
  const artY = 132;
  const artW = W - 100;
  const artH = 340;

  ctx.fillStyle = '#0A0C1A';
  ctx.fillRect(artX - 4, artY - 4, artW + 8, artH + 8);

  // Biome sky gradient bands
  const skyGrad = ctx.createLinearGradient(0, artY, 0, artY + artH - 64);
  skyGrad.addColorStop(0, biome.skyTop);
  skyGrad.addColorStop(0.55, biome.skyMid);
  skyGrad.addColorStop(1, biome.skyHorizon);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(artX, artY, artW, artH);

  // Retro pixel stars & celestial body
  ctx.fillStyle = 'rgba(255, 250, 220, 0.75)';
  const starCoords = [
    [82, 162], [148, 190], [220, 158], [310, 178], [412, 155], [510, 185], [548, 160],
  ];
  for (const [sx, sy] of starCoords) {
    ctx.fillRect(sx, sy, 4, 4);
  }
  ctx.fillStyle = biome.celestialColor;
  ctx.fillRect(artX + artW - 96, artY + 32, 48, 48);
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.fillRect(artX + artW - 90, artY + 38, 16, 16);

  // Distant pixel mountains
  ctx.fillStyle = biome.farMountain;
  const peaks = [
    [artX, artY + 230, 130],
    [artX + 95, artY + 210, 160],
    [artX + 230, artY + 225, 150],
    [artX + 360, artY + 200, 180],
  ];
  for (const [px, py, pw] of peaks) {
    ctx.beginPath();
    ctx.moveTo(px, artY + artH - 60);
    ctx.lineTo(px + pw / 2, py);
    ctx.lineTo(px + pw, artY + artH - 60);
    ctx.closePath();
    ctx.fill();
  }

  // Pixel ground inside art window
  const groundTop = artY + artH - 62;
  ctx.fillStyle = biome.grassTop;
  ctx.fillRect(artX, groundTop, artW, 14);
  ctx.fillStyle = biome.grassTrim;
  ctx.fillRect(artX, groundTop + 14, artW, 6);
  ctx.fillStyle = biome.dirtMain;
  ctx.fillRect(artX, groundTop + 20, artW, 42);
  ctx.fillStyle = biome.dirtDark;
  for (let gx = artX + 12; gx < artX + artW - 12; gx += 36) {
    ctx.fillRect(gx, groundTop + 30, 18, 8);
    ctx.fillRect(gx + 14, groundTop + 46, 14, 8);
  }

  // Hero spotlight glow
  ctx.fillStyle = rarityInfo.glow;
  ctx.fillRect(W / 2 - 84, groundTop - 160, 168, 160);

  // Draw Hero Sprite at 7x crisp pixel scale + Wardrobe!
  const spriteTable = CHARACTER_SPRITES as Record<string, CharacterSpriteSet>;
  const spriteSet =
    characterId === 'custom' && customCharacter
      ? buildCustomSpriteSet(customCharacter)
      : characterId === 'custom'
        ? CHARACTER_SPRITES.stride
        : (spriteTable[characterId] ?? CHARACTER_SPRITES.stride);
  const heroGrid = spriteSet.frames.run[0];
  const heroScale = 7;
  const heroW = heroGrid[0].length;
  const heroH = heroGrid.length;
  const heroCenterX = Math.round(W / 2 + (petId !== 'none' ? 28 : 0));
  const heroFeetY = groundTop + 2;

  // Ground shadow
  ctx.fillStyle = 'rgba(10, 12, 24, 0.45)';
  ctx.fillRect(heroCenterX - 44, groundTop - 4, 88, 10);

  // Cape behind hero
  drawCardHeroExtras(ctx, 'none', capeId, heroCenterX, heroFeetY, heroW, heroH, heroScale);
  // Hero sprite
  drawPixelGrid(
    ctx,
    heroGrid,
    spriteSet.palette,
    Math.round(heroCenterX - (heroW * heroScale) / 2),
    Math.round(heroFeetY - heroH * heroScale),
    heroScale,
    false,
  );
  // Hat on top of hero
  drawCardHeroExtras(ctx, hatId, 'none', heroCenterX, heroFeetY, heroW, heroH, heroScale);

  // Draw equipped Pet Companion beside hero!
  if (petId !== 'none') {
    const petScale = 6;
    const petX = heroCenterX - 134;
    if (petId === 'fox') {
      ctx.fillStyle = 'rgba(10, 12, 24, 0.35)';
      ctx.fillRect(petX + 6, groundTop - 4, 48, 8);
      drawPixelGrid(ctx, PET_FOX_SPRITE, PET_FOX_PALETTE, petX, groundTop - 54, petScale, false);
    } else if (petId === 'owl') {
      drawPixelGrid(ctx, PET_OWL_SPRITE, PET_OWL_PALETTE, petX, groundTop - 132, petScale, false);
    } else if (petId === 'dragon') {
      drawPixelGrid(ctx, PET_DRAGON_SPRITE, PET_DRAGON_PALETTE, petX, groundTop - 122, petScale, false);
    } else if (petId === 'reindeer') {
      drawPixelGrid(ctx, PET_REINDEER_SPRITE, PET_REINDEER_PALETTE, petX, groundTop - 124, petScale, false);
    } else if (petId === 'cyberCat') {
      ctx.fillStyle = 'rgba(10, 12, 24, 0.35)';
      ctx.fillRect(petX + 6, groundTop - 4, 48, 8);
      drawPixelGrid(
        ctx,
        PET_CYBER_CAT_SPRITE,
        PET_CYBER_CAT_PALETTE,
        petX,
        groundTop - 54,
        petScale,
        false,
      );
    } else if (petId === 'phoenix') {
      drawPixelGrid(
        ctx,
        PET_PHOENIX_SPRITE,
        PET_PHOENIX_PALETTE,
        petX,
        groundTop - 132,
        petScale,
        false,
      );
    }
  }

  // Hero Nameplate Ribbon overlaid at top-left of art frame
  ctx.fillStyle = 'rgba(12, 16, 36, 0.88)';
  ctx.fillRect(artX + 12, artY + 12, 260, 42);
  ctx.strokeStyle = rarityInfo.borderOuter;
  ctx.lineWidth = 2;
  ctx.strokeRect(artX + 12, artY + 12, 260, 42);
  ctx.font = '14px "Press Start 2P", monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(spriteSet.name, artX + 26, artY + 39, 232);

  // v6.0 Odyssey Crown Gold Stamp (top-right of art frame when omegaDefeated)
  let rightBadgeY = artY + 12;
  if (badges.odysseyCrown) {
    const stampW = 212;
    const stampH = 38;
    const stampX = artX + artW - stampW - 12;
    ctx.fillStyle = 'rgba(28, 20, 6, 0.92)';
    ctx.fillRect(stampX, rightBadgeY, stampW, stampH);
    ctx.strokeStyle = '#FFE05C';
    ctx.lineWidth = 3;
    ctx.strokeRect(stampX, rightBadgeY, stampW, stampH);
    // Mini pixel gold crown icon
    ctx.fillStyle = '#FFE048';
    ctx.fillRect(stampX + 12, rightBadgeY + 12, 4, 10);
    ctx.fillRect(stampX + 19, rightBadgeY + 9, 4, 13);
    ctx.fillRect(stampX + 26, rightBadgeY + 12, 4, 10);
    ctx.fillRect(stampX + 12, rightBadgeY + 20, 18, 4);
    ctx.fillStyle = '#FF4868';
    ctx.fillRect(stampX + 19, rightBadgeY + 20, 4, 3);
    ctx.font = 'bold 10px "Press Start 2P", monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFE05C';
    ctx.fillText('ODYSSEY CROWN', stampX + 38, rightBadgeY + 24, stampW - 46);
    rightBadgeY += stampH + 8;
  }

  // v6.0 Odyssey Stage + Star Rating badge
  if (badges.odysseyStageLabel && badges.odysseyStarsText) {
    const pillW = 212;
    const pillH = 34;
    const pillX = artX + artW - pillW - 12;
    ctx.fillStyle = 'rgba(12, 18, 42, 0.9)';
    ctx.fillRect(pillX, rightBadgeY, pillW, pillH);
    ctx.strokeStyle = '#FFE05C';
    ctx.lineWidth = 2;
    ctx.strokeRect(pillX, rightBadgeY, pillW, pillH);
    ctx.font = '9px "Press Start 2P", monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#78E8FF';
    ctx.fillText(badges.odysseyStageLabel, pillX + 10, rightBadgeY + 21, 132);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#FFE05C';
    ctx.fillText(badges.odysseyStarsText, pillX + pillW - 10, rightBadgeY + 22, 64);
    rightBadgeY += pillH + 8;
  }

  // v6.0 Ghost Victory badge
  if (badges.ghostVictoryLabel) {
    const ghostW = 196;
    const ghostH = 30;
    const ghostX = artX + artW - ghostW - 12;
    ctx.fillStyle = 'rgba(10, 28, 40, 0.9)';
    ctx.fillRect(ghostX, rightBadgeY, ghostW, ghostH);
    ctx.strokeStyle = '#58F8E8';
    ctx.lineWidth = 2;
    ctx.strokeRect(ghostX, rightBadgeY, ghostW, ghostH);
    ctx.font = '9px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#78FFF0';
    ctx.fillText(`👻 ${badges.ghostVictoryLabel}`, ghostX + ghostW / 2, rightBadgeY + 20, ghostW - 14);
  }

  // 4. Level & Biome Banner Strip
  ctx.fillStyle = '#1D254A';
  ctx.fillRect(50, 486, W - 100, 42);
  ctx.strokeStyle = '#3B4A84';
  ctx.lineWidth = 2;
  ctx.strokeRect(50, 486, W - 100, 42);
  ctx.font = '11px "Press Start 2P", monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#78F0A8';
  ctx.fillText(`LV ${summary.level} ${levelName} · ${summary.zoneName}`, W / 2, 513, W - 124);

  // 5. Primary Score Hero Box
  ctx.fillStyle = '#10142A';
  ctx.fillRect(50, 542, W - 100, 96);
  ctx.strokeStyle = rarityInfo.borderOuter;
  ctx.lineWidth = 3;
  ctx.strokeRect(50, 542, W - 100, 96);

  ctx.font = '11px "Press Start 2P", monospace';
  ctx.fillStyle = '#A8B8E8';
  ctx.fillText('FINAL SCORE', W / 2, 568);
  ctx.font = '32px "Press Start 2P", monospace';
  ctx.fillStyle = '#FFE05C';
  ctx.fillText(Math.round(summary.score).toLocaleString(), W / 2, 620, W - 130);

  // 6. 4-Cell Stat Grid (BEST, DIST, COINS, BOSS KO / STOMPS)
  const stats = [
    { label: 'BEST SCORE', value: Math.round(summary.bestScore).toLocaleString(), color: '#FFFFFF' },
    { label: 'DISTANCE', value: `${Math.round(summary.distance).toLocaleString()}M`, color: '#78E8FF' },
    { label: 'COINS', value: `${summary.coins.toLocaleString()} C`, color: '#FFE05C' },
    {
      label: summary.bossesDefeated > 0 ? 'BOSSES KO' : 'STOMPS',
      value: summary.bossesDefeated > 0 ? `${summary.bossesDefeated} KO` : String(summary.stomps),
      color: summary.bossesDefeated > 0 ? '#FF6888' : '#78F0A8',
    },
  ];
  const hasRelics = Array.isArray(summary.activeRelics) && summary.activeRelics.length > 0;
  const cellW = (W - 100 - 16) / 2;
  const cellH = hasRelics ? 66 : 74;
  const cellGapY = hasRelics ? 10 : 14;
  for (let i = 0; i < stats.length; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const cx = 50 + col * (cellW + 16);
    const cy = 650 + row * (cellH + cellGapY);
    ctx.fillStyle = '#182042';
    ctx.fillRect(cx, cy, cellW, cellH);
    ctx.strokeStyle = '#38467C';
    ctx.lineWidth = 2;
    ctx.strokeRect(cx, cy, cellW, cellH);

    ctx.font = '10px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#98ACDC';
    ctx.fillText(stats[i].label, cx + cellW / 2, cy + 24, cellW - 16);

    ctx.font = '17px "Press Start 2P", monospace';
    ctx.fillStyle = stats[i].color;
    ctx.fillText(stats[i].value, cx + cellW / 2, cy + (hasRelics ? 50 : 56), cellW - 18);
  }

  // 6b. Compact Relic Badges Row (v5.0 Relic Rush)
  if (hasRelics && summary.activeRelics) {
    const relics = summary.activeRelics;
    const badgeY = 804;
    const badgeH = 26;
    const maxVisible = 5;
    const visible = relics.slice(0, maxVisible);
    const overflow = relics.length - visible.length;
    ctx.font = '8px "Press Start 2P", monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#A8B8E8';
    ctx.fillText('RELICS', 52, badgeY + 17);

    let bx = 122;
    for (let i = 0; i < visible.length; i++) {
      const def = getRelicDef(visible[i]);
      const pillW = 76;
      ctx.fillStyle = '#141B38';
      ctx.fillRect(bx, badgeY, pillW, badgeH);
      ctx.strokeStyle = def.accentColor;
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, badgeY, pillW, badgeH);
      ctx.fillStyle = def.accentColor;
      ctx.textAlign = 'center';
      ctx.fillText(`${def.badge}`, bx + pillW / 2, badgeY + 17, pillW - 8);
      bx += pillW + 8;
    }
    if (overflow > 0) {
      ctx.fillStyle = '#FFE05C';
      ctx.textAlign = 'left';
      ctx.fillText(`+${overflow}`, bx + 2, badgeY + 17);
    }
  }

  // 7. Holographic corner sparkles for EPIC / LEGENDARY cards (kept cleanly outside Hero Nameplate)
  if (rarityInfo.rarity === 'EPIC' || rarityInfo.rarity === 'LEGENDARY') {
    const sparkles = [
      [W - 86, 158],
      [W - 148, 178],
      [84, 212],
      [84, 444],
      [W - 92, 438],
      [W / 2 + 120, 210],
    ];
    for (const [sx, sy] of sparkles) {
      ctx.fillStyle = rarityInfo.accent;
      ctx.fillRect(sx - 4, sy, 9, 2);
      ctx.fillRect(sx, sy - 4, 2, 9);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(sx, sy, 2, 2);
    }
  }

  // 8. Trading Card Footer (non-overlapping left/right columns with maxWidth caps)
  const now = new Date();
  const localDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const dateStr = data.dateLabel ?? localDate;
  ctx.font = '8px "Press Start 2P", monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8898C8';
  ctx.fillText(`PIXEL STRIDE v8.7.0-beta.2 · ${dateStr}`, 52, H - 46, 290);

  ctx.textAlign = 'right';
  ctx.fillStyle = rarityInfo.accent;
  ctx.fillText('PLAY FREE ON WEB & ANDROID', W - 52, H - 46, 224);
}

export interface RunCardActionResult {
  ok: boolean;
  status?: string;
  canceled?: boolean;
}

export function buildRunCardFilename(score: number): string {
  return `pixel-stride-card-${Math.max(0, Math.floor(score))}.png`;
}

export function buildRunCardShareText(summary: RunSnapshot): string {
  const badges = getRunCardBadges(summary);
  const extras: string[] = [];
  if (badges.odysseyStageLabel && badges.odysseyStarsText) {
    extras.push(`${badges.odysseyStageLabel} ${badges.odysseyStarsText}`);
  }
  if (badges.odysseyCrown) {
    extras.push('👑 ODYSSEY CROWN');
  }
  if (badges.ghostVictoryLabel) {
    extras.push(`👻 ${badges.ghostVictoryLabel}`);
  }
  const suffix = extras.length > 0 ? ` [${extras.join(' · ')}]` : '';
  return `🏃 Pixel Stride — Score ${summary.score.toLocaleString()} · LV ${summary.level} (${summary.distance}m)!${suffix}`;
}

export function extractPngBase64(dataUrl: string): string {
  const prefix = 'data:image/png;base64,';
  return dataUrl.startsWith(prefix) ? dataUrl.slice(prefix.length) : dataUrl;
}

export function runCardCanvasToBase64(canvas: HTMLCanvasElement): string {
  return extractPngBase64(canvas.toDataURL('image/png'));
}

export function runCardCanvasToBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png');
  });
}

function triggerBrowserDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function isShareCanceledError(err: unknown): boolean {
  if (!err) return false;
  const msg = err instanceof Error ? err.message : String(err);
  return /cancel|abort|dismiss/i.test(msg);
}

export async function saveRunCardPng(
  canvas: HTMLCanvasElement,
  summary: RunSnapshot,
): Promise<RunCardActionResult> {
  const fileName = buildRunCardFilename(summary.score);
  const blob = await runCardCanvasToBlob(canvas);
  if (!blob) return { ok: false, status: 'SAVE FAILED' };
  triggerBrowserDownload(blob, fileName);
  return { ok: true, status: 'SAVED PNG!' };
}

export async function shareRunCardPng(
  canvas: HTMLCanvasElement,
  summary: RunSnapshot,
): Promise<RunCardActionResult> {
  const fileName = buildRunCardFilename(summary.score);
  const text = buildRunCardShareText(summary);
  const blob = await runCardCanvasToBlob(canvas);
  if (!blob) return { ok: false, status: 'SHARE FAILED' };
  try {
    if (
      typeof File !== 'undefined' &&
      typeof navigator !== 'undefined' &&
      typeof navigator.canShare === 'function'
    ) {
      const file = new File([blob], fileName, { type: 'image/png' });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ title: 'Pixel Stride Run Card', text, files: [file] });
        return { ok: true, status: 'SHARED!' };
      }
    }
    // Fallback on desktop browsers without Web Share file support
    triggerBrowserDownload(blob, fileName);
    return { ok: true, status: 'SAVED PNG!' };
  } catch (err) {
    if (isShareCanceledError(err)) {
      return { ok: false, canceled: true };
    }
    return { ok: false, status: 'SHARE FAILED' };
  }
}
