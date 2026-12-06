// Hand-crafted 8-bit pixel-art sprite matrices rendered via integer rectangles
// Palette keys map single characters to authentic NES/Famicom colors

import type { CharacterId, PlayableHeroId } from './types';

export type PixelGrid = readonly string[];

const spriteCache = new WeakMap<PixelGrid, WeakMap<Record<string, string>, Map<number, HTMLCanvasElement>>>();
const flashSpriteCache = new WeakMap<PixelGrid, Map<number, HTMLCanvasElement>>();

function getCachedSpriteCanvas(
  grid: PixelGrid,
  palette: Record<string, string>,
  pixelSize: number,
  whiteFlash: boolean,
): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || grid.length === 0) return null;
  let sizeMap: Map<number, HTMLCanvasElement> | undefined;
  if (whiteFlash) {
    sizeMap = flashSpriteCache.get(grid);
    if (!sizeMap) {
      sizeMap = new Map();
      flashSpriteCache.set(grid, sizeMap);
    }
  } else {
    let palMap = spriteCache.get(grid);
    if (!palMap) {
      palMap = new WeakMap();
      spriteCache.set(grid, palMap);
    }
    sizeMap = palMap.get(palette);
    if (!sizeMap) {
      sizeMap = new Map();
      palMap.set(palette, sizeMap);
    }
  }

  const existing = sizeMap.get(pixelSize);
  if (existing) return existing;

  let maxCols = 0;
  for (let r = 0; r < grid.length; r++) {
    if (grid[r].length > maxCols) maxCols = grid[r].length;
  }
  if (maxCols === 0) return null;

  const offscreen = document.createElement('canvas');
  offscreen.width = Math.max(1, Math.ceil(maxCols * pixelSize));
  offscreen.height = Math.max(1, Math.ceil(grid.length * pixelSize));
  const octx = offscreen.getContext('2d');
  if (!octx) return null;
  octx.imageSmoothingEnabled = false;
  for (let row = 0; row < grid.length; row++) {
    const line = grid[row];
    for (let col = 0; col < line.length; col++) {
      const ch = line[col];
      if (ch === '.' || ch === ' ') continue;
      const color = whiteFlash ? '#FFFFFF' : palette[ch];
      if (!color) continue;
      octx.fillStyle = color;
      octx.fillRect(col * pixelSize, row * pixelSize, pixelSize, pixelSize);
    }
  }
  sizeMap.set(pixelSize, offscreen);
  return offscreen;
}

export function drawPixelGrid(
  ctx: CanvasRenderingContext2D,
  grid: PixelGrid,
  palette: Record<string, string>,
  x: number,
  y: number,
  pixelSize = 1,
  whiteFlash = false,
): void {
  const bx = Math.round(x);
  const by = Math.round(y);
  const cached = getCachedSpriteCanvas(grid, palette, pixelSize, whiteFlash);
  if (cached && typeof ctx.drawImage === 'function') {
    ctx.drawImage(cached, bx, by);
    return;
  }
  for (let row = 0; row < grid.length; row++) {
    const line = grid[row];
    for (let col = 0; col < line.length; col++) {
      const ch = line[col];
      if (ch === '.' || ch === ' ') continue;
      const color = whiteFlash ? '#FFFFFF' : palette[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(bx + col * pixelSize, by + row * pixelSize, pixelSize, pixelSize);
    }
  }
}

export const RUNNER_PALETTE: Record<string, string> = {
  K: '#121324', // dark outline
  H: '#304488', // navy helmet/cap
  h: '#5878D0', // cap highlight
  V: '#FFE066', // amber visor goggles
  S: '#FFCC98', // skin
  R: '#E83B48', // crimson scarf
  r: '#A41E34', // scarf shade
  T: '#F4F2E8', // tunic white
  t: '#B8C2DC', // tunic shade
  B: '#283668', // shorts/pants
  O: '#F09028', // boots/accent
  o: '#9E4C14', // boot shade
};

// 16x24 retro adventurer sprites (pixelSize = 1 on 480x270 canvas, super crisp)
const RUNNER_RUN_0: PixelGrid = [
  '.....KKKKKK.....',
  '....KhhhhHHK....',
  '...KhHHHHHHHK...',
  '...KHHKVVVVKK...',
  '...KSSKVVVVK....',
  '....KSSSSSK.....',
  '..KKKRRRRRKK....',
  '.KRrRRRRRRRK....',
  'Krr..KTTTTK.....',
  '.....KTTtTK.....',
  '....KTTTTTTK....',
  '....KTSKTtTK....',
  '....KK.KBBBK....',
  '.......KBBBK....',
  '......KBK.KBK...',
  '.....KBK...KBK..',
  '....KOK.....KOK.',
  '....KOoK....KOoK',
  '....KKKK....KKKK',
];

const RUNNER_RUN_1: PixelGrid = [
  '.....KKKKKK.....',
  '....KhhhhHHK....',
  '...KhHHHHHHHK...',
  '...KHHKVVVVKK...',
  '...KSSKVVVVK....',
  '....KSSSSSK.....',
  '.KKKKRRRRRKK....',
  'KRrRRRRRRRRK....',
  '.K...KTTTTK.....',
  '.....KTTtTK.....',
  '.....KTTTTK.....',
  '.....KTtTSK.....',
  '......KBBBK.....',
  '......KBBBK.....',
  '......KBKBK.....',
  '......KBKBK.....',
  '......KOKOK.....',
  '.....KOoKOoK....',
  '.....KKKKKKK....',
];

const RUNNER_RUN_2: PixelGrid = [
  '.....KKKKKK.....',
  '....KhhhhHHK....',
  '...KhHHHHHHHK...',
  '...KHHKVVVVKK...',
  '...KSSKVVVVK....',
  '....KSSSSSK.....',
  '..KKKRRRRRKK....',
  'KrrRRRRRRRRK....',
  '.KK..KTTTTK.....',
  '.....KTTtTK.....',
  '....KTTTTTTK....',
  '....KTtTKTSK....',
  '.....KBBBK.KK...',
  '.....KBBBK......',
  '....KBK.KBK.....',
  '....KBK..KBK....',
  '...KOK....KOK...',
  '...KOoK...KOoK..',
  '...KKKK...KKKK..',
];

const RUNNER_JUMP: PixelGrid = [
  '.....KKKKKK.....',
  '....KhhhhHHK....',
  '...KhHHHHHHHK...',
  '...KHHKVVVVKK...',
  '...KSSKVVVVK....',
  '....KSSSSSK.....',
  '..KKKRRRRRKK....',
  '.KrrRRRRRRRK....',
  'Kr...KTTTTKKK...',
  '.....KTTtTTTK...',
  '....KTTTTKTSK...',
  '....KBBBK.KK....',
  '...KBKKBBK......',
  '..KOK..KBK......',
  '..KOoK..KOK.....',
  '..KKKK..KOoK....',
  '........KKKK....',
];

const RUNNER_DUCK: PixelGrid = [
  '.....KKKKKK.....',
  '....KhhhhHHK....',
  '...KhHHHHHHHK...',
  '..KKHHKVVVVKK...',
  'KrrRRRRRRRRK....',
  '.KKKTTTTTTTK....',
  '...KTTtTTTSK....',
  '..KBBBBBBBK.....',
  '.KOKK..KOKK.....',
  '.KOoK..KOoK.....',
  '.KKKK..KKKK.....',
];

export const RUNNER_FRAMES = {
  run: [RUNNER_RUN_0, RUNNER_RUN_1, RUNNER_RUN_2, RUNNER_RUN_1],
  jump: RUNNER_JUMP,
  duck: RUNNER_DUCK,
};

// Lily — Lily-of-the-valley retro adventurer (16x19 run, 16x17 jump, 16x11 duck)
export const LILY_PALETTE: Record<string, string> = {
  K: '#121324', // dark outline
  H: '#7B3428', // chestnut hair & ponytail
  h: '#C86844', // hair highlight
  F: '#FFFDF5', // white lily blossom
  L: '#48C868', // emerald leaf hairband
  S: '#FFD0A4', // warm skin
  E: '#223868', // eye
  R: '#E85898', // rose-magenta scarf ribbon
  r: '#A82864', // ribbon shade
  T: '#38B87C', // emerald tunic
  t: '#207C58', // tunic shade
  B: '#2E2854', // deep plum leggings
  O: '#F4C848', // golden boots
  o: '#B8781C', // boot shade
};

const LILY_RUN_0: PixelGrid = [
  '.....KKKKKK.....',
  '....KhhHHFFK....',
  '...KhHHLLLHHK...',
  '..KHHHKSSSSEK...',
  '.KHHhKKSSSSSK...',
  '..KK..KSSSSK....',
  '..KKKRRRRRKK....',
  '.KRrRRRRRRRK....',
  'Krr..KTTTTK.....',
  '.....KTTtTK.....',
  '....KTTTTTTK....',
  '....KTSKTtTK....',
  '....KK.KBBBK....',
  '.......KBBBK....',
  '......KBK.KBK...',
  '.....KBK...KBK..',
  '....KOK.....KOK.',
  '....KOoK....KOoK',
  '....KKKK....KKKK',
];

const LILY_RUN_1: PixelGrid = [
  '.....KKKKKK.....',
  '....KhhHHFFK....',
  '...KhHHLLLHHK...',
  '..KHHHKSSSSEK...',
  '.KHHhKKSSSSSK...',
  '..KK..KSSSSK....',
  '.KKKKRRRRRKK....',
  'KRrRRRRRRRRK....',
  '.K...KTTTTK.....',
  '.....KTTtTK.....',
  '.....KTTTTK.....',
  '.....KTtTSK.....',
  '......KBBBK.....',
  '......KBBBK.....',
  '......KBKBK.....',
  '......KBKBK.....',
  '......KOKOK.....',
  '.....KOoKOoK....',
  '.....KKKKKKK....',
];

const LILY_RUN_2: PixelGrid = [
  '.....KKKKKK.....',
  '....KhhHHFFK....',
  '...KhHHLLLHHK...',
  '..KHHHKSSSSEK...',
  '.KHHhKKSSSSSK...',
  '..KK..KSSSSK....',
  '..KKKRRRRRKK....',
  'KrrRRRRRRRRK....',
  '.KK..KTTTTK.....',
  '.....KTTtTK.....',
  '....KTTTTTTK....',
  '....KTtTKTSK....',
  '.....KBBBK.KK...',
  '.....KBBBK......',
  '....KBK.KBK.....',
  '....KBK..KBK....',
  '...KOK....KOK...',
  '...KOoK...KOoK..',
  '...KKKK...KKKK..',
];

const LILY_JUMP: PixelGrid = [
  '.....KKKKKK.....',
  '....KhhHHFFK....',
  '...KhHHLLLHHK...',
  '.KKHHHKSSSSEK...',
  'KHHhKKKSSSSSK...',
  '.KK...KSSSSK....',
  '..KKKRRRRRKK....',
  '.KrrRRRRRRRK....',
  'Kr...KTTTTKKK...',
  '.....KTTtTTTK...',
  '....KTTTTKTSK...',
  '....KBBBK.KK....',
  '...KBKKBBK......',
  '..KOK..KBK......',
  '..KOoK..KOK.....',
  '..KKKK..KOoK....',
  '........KKKK....',
];

const LILY_DUCK: PixelGrid = [
  '.....KKKKKK.....',
  '....KhhHHFFK....',
  '..KKhHHLLLHHK...',
  '.KHHhHKSSSSEK...',
  'KrrRRRRRRRRK....',
  '.KKKTTTTTTTK....',
  '...KTTtTTTSK....',
  '..KBBBBBBBK.....',
  '.KOKK..KOKK.....',
  '.KOoK..KOoK.....',
  '.KKKK..KKKK.....',
];

export const LILY_FRAMES = {
  run: [LILY_RUN_0, LILY_RUN_1, LILY_RUN_2, LILY_RUN_1],
  jump: LILY_JUMP,
  duck: LILY_DUCK,
};

// Pixel Knight — Armored 4-HP retro champion (16x19 run, 16x17 jump, 16x11 duck)
export const KNIGHT_PALETTE: Record<string, string> = {
  K: '#121324', // dark outline
  H: '#8CA0C4', // steel helm
  h: '#DCE8FF', // steel highlight
  V: '#58E8FF', // glowing cyan visor
  S: '#48587C', // inner visor shadow
  R: '#4888FF', // royal cobalt plume/cape
  r: '#2448A8', // cape shade
  T: '#A8B8D8', // chestplate silver
  t: '#647498', // armor shade
  B: '#384468', // greaves
  O: '#FFE05C', // gilded boots
  o: '#B88418', // boot shade
};

// Shadow Ninja — Dark slate hood, purple scarf & glowing cyan eyes
export const NINJA_PALETTE: Record<string, string> = {
  K: '#10101E', // deep shadow outline
  H: '#22243A', // dark slate hood
  h: '#3E4268', // hood highlight
  V: '#58F0FF', // glowing cyan eyes/visor
  S: '#1A1C30', // ninja face mask
  R: '#C858FF', // neon purple scarf
  r: '#7828B8', // scarf shade
  T: '#262842', // shinobi tunic
  t: '#181A2E', // tunic shade
  B: '#181A2E', // shinobi pants
  O: '#C858FF', // purple tabi wrap
  o: '#6820A0', // boot shade
};

// Astro Bot — Crisp white/cyan space visor & jet-orange trim
export const ASTRO_PALETTE: Record<string, string> = {
  K: '#121526', // dark outline
  H: '#DCE8FA', // space helmet white
  h: '#FFFFFF', // visor/helm sheen
  V: '#48F0FF', // glowing cyan space visor
  S: '#244668', // visor inner glass
  R: '#FF8828', // jet-orange collar trim
  r: '#B84814', // trim shade
  T: '#EAF2FF', // spacesuit chassis
  t: '#A8BCD8', // chassis shade
  B: '#586C94', // pressurized legs
  O: '#FFE05C', // thruster boots
  o: '#B88418', // boot shade
};

// Volt Spark — Electric cyan/gold visor & lightning trim
export const VOLT_PALETTE: Record<string, string> = {
  K: '#101428', // dark outline
  H: '#1E3C78', // electric cobalt helm
  h: '#58C8FF', // lightning crest highlight
  V: '#FFE848', // electric gold visor
  S: '#FFCC98', // warm skin
  R: '#58F0FF', // plasma cyan scarf/trim
  r: '#1888D8', // trim shade
  T: '#263864', // insulated bolt suit
  t: '#162244', // suit shade
  B: '#182446', // dark leggings
  O: '#FFE848', // spark boots
  o: '#C87814', // boot shade
};

// Terra Golem — Stone/amber armored silhouette & glowing core
export const GOLEM_PALETTE: Record<string, string> = {
  K: '#14121E', // dark outline
  H: '#7A8094', // carved stone helm
  h: '#B4BCD0', // stone edge highlight
  V: '#FFAA38', // glowing amber eyes/core
  G: '#FFE878', // core center glow
  S: '#54586C', // inner stone shadow
  R: '#E89848', // amber shoulder runes
  r: '#9E541C', // rune shade
  T: '#6E7488', // stone armor torso
  t: '#4A4E62', // stone torso shade
  B: '#444A5E', // heavy stone legs
  O: '#FFAA38', // amber core boots
  o: '#A45818', // boot shade
};

const GOLEM_RUN_0: PixelGrid = [
  '....KKKKKKKK....',
  '...KhhhhHHHHK...',
  '..KhHHHHHHHHHK..',
  '..KHHKVVVVKKHK..',
  '..KSSKVVVVKSSK..',
  '...KSSSSSSSSK...',
  '.KKKKRRRRRRKKKK.',
  'KRRTTTTTTTTTTTRK',
  'KrTKTTVVVVTTKTrK',
  '.KKKTTVGTVTTKKK.',
  '...KTTVVVVTTK...',
  '...KTTTttTTTK...',
  '...KK.KBBBK.KK..',
  '......KBBBK.....',
  '.....KBK.KBK....',
  '....KBK...KBK...',
  '...KOK.....KOK..',
  '...KOoK....KOoK.',
  '...KKKK....KKKK.',
];

const GOLEM_RUN_1: PixelGrid = [
  '....KKKKKKKK....',
  '...KhhhhHHHHK...',
  '..KhHHHHHHHHHK..',
  '..KHHKVVVVKKHK..',
  '..KSSKVVVVKSSK..',
  '...KSSSSSSSSK...',
  '.KKKKRRRRRRKKKK.',
  'KRRTTTTTTTTTTTRK',
  'KrTKTTVVVVTTKTrK',
  '.KKKTTVGTVTTKKK.',
  '...KTTVVVVTTK...',
  '...KTTTttTTTK...',
  '.....KBBBBBK....',
  '.....KBBBBBK....',
  '.....KBK.KBK....',
  '.....KBK.KBK....',
  '.....KOK.KOK....',
  '....KOoK.KOoK...',
  '....KKKKKKKKK...',
];

const GOLEM_RUN_2: PixelGrid = [
  '....KKKKKKKK....',
  '...KhhhhHHHHK...',
  '..KhHHHHHHHHHK..',
  '..KHHKVVVVKKHK..',
  '..KSSKVVVVKSSK..',
  '...KSSSSSSSSK...',
  '.KKKKRRRRRRKKKK.',
  'KRRTTTTTTTTTTTRK',
  'KrTKTTVVVVTTKTrK',
  '.KKKTTVGTVTTKKK.',
  '...KTTVVVVTTK...',
  '...KTTTttTTTK...',
  '....KBBBBBK.KK..',
  '....KBBBBBK.....',
  '...KBK..KBK.....',
  '...KBK...KBK....',
  '..KOK.....KOK...',
  '..KOoK....KOoK..',
  '..KKKK....KKKK..',
];

const GOLEM_JUMP: PixelGrid = [
  '....KKKKKKKK....',
  '...KhhhhHHHHK...',
  '..KhHHHHHHHHHK..',
  '..KHHKVVVVKKHK..',
  '..KSSKVVVVKSSK..',
  '...KSSSSSSSSK...',
  '.KKKKRRRRRRKKKK.',
  'KRRTTTTTTTTTTTRK',
  'KrTKTTVGTVTTKTrK',
  '.KKKTTVVVVTTKKK.',
  '...KBBBBBBBK....',
  '..KBKK...KBBK...',
  '.KOK......KBK...',
  '.KOoK.....KOK...',
  '.KKKK.....KOoK..',
  '..........KKKK..',
  '................',
];

const GOLEM_DUCK: PixelGrid = [
  '....KKKKKKKK....',
  '...KhhhhHHHHK...',
  '..KhHHHHHHHHHK..',
  '.KKHHKVVVVKKHKK.',
  'KRRRRTTTTTTRRRRK',
  'KrTTTVGTVTTTrTTK',
  '.KKTTVVVVTTTKKK.',
  '..KBBBBBBBBBK...',
  '.KOKK....KOKK...',
  '.KOoK....KOoK...',
  '.KKKK....KKKK...',
];

export const GOLEM_FRAMES = {
  run: [GOLEM_RUN_0, GOLEM_RUN_1, GOLEM_RUN_2, GOLEM_RUN_1],
  jump: GOLEM_JUMP,
  duck: GOLEM_DUCK,
};

export interface CharacterSpriteSet {
  id: CharacterId;
  name: string;
  perk: string;
  palette: Record<string, string>;
  frames: {
    run: PixelGrid[];
    jump: PixelGrid;
    duck: PixelGrid;
  };
}

export const CHARACTER_SPRITES: Record<PlayableHeroId, CharacterSpriteSet> = {
  stride: {
    id: 'stride',
    name: 'STRIDE',
    perk: '+25% STOMP BONUS',
    palette: RUNNER_PALETTE,
    frames: RUNNER_FRAMES,
  },
  lily: {
    id: 'lily',
    name: 'LILY',
    perk: 'COIN AURA + PETALS',
    palette: LILY_PALETTE,
    frames: LILY_FRAMES,
  },
  knight: {
    id: 'knight',
    name: 'SIR PIXEL',
    perk: '4 MAX HEARTS',
    palette: KNIGHT_PALETTE,
    frames: RUNNER_FRAMES,
  },
  ninja: {
    id: 'ninja',
    name: 'SHADOW NINJA',
    perk: 'SMOKE DASH DOUBLE-JUMP',
    palette: NINJA_PALETTE,
    frames: RUNNER_FRAMES,
  },
  astro: {
    id: 'astro',
    name: 'ASTRO BOT',
    perk: 'LOW-G AIR GLIDE',
    palette: ASTRO_PALETTE,
    frames: RUNNER_FRAMES,
  },
  volt: {
    id: 'volt',
    name: 'VOLT SPARK',
    perk: 'SHOCK DASH ZAP',
    palette: VOLT_PALETTE,
    frames: RUNNER_FRAMES,
  },
  golem: {
    id: 'golem',
    name: 'TERRA GOLEM',
    perk: '4 HP + HEAVY SLAM',
    palette: GOLEM_PALETTE,
    frames: GOLEM_FRAMES,
  },
};

// Shell Hopper (18x16 animated beetle critter)
export const HOPPER_PALETTE: Record<string, string> = {
  K: '#141122',
  G: '#38B858',
  g: '#1E7440',
  L: '#9CF068',
  W: '#FFFFFF',
  R: '#F04858',
  Y: '#FFE058',
};

export const HOPPER_IDLE: PixelGrid = [
  '....KKKKKKKKKK....',
  '..KKLLLLGGGGGGKK..',
  '.KLLGGGGGGGGggggK.',
  '.KLGWWKGGWWKggggK.',
  'KGGGWKKGGWKKgggggK',
  'KGGGGGGGGGGggggggK',
  'KggggRRRRRRggggggK',
  '.KKKKKKKKKKKKKKKK.',
  '..KYYK......KYYK..',
  '.KYYKK......KKYYK.',
  '.KKKK........KKKK.',
];

export const HOPPER_CROUCH: PixelGrid = [
  '..................',
  '...KKKKKKKKKKKK...',
  '.KKYYYYYYYYYYYYKK.',
  'KYYGWWKGGWWKgggggK',
  'KGGGWKKGGWKKgggggK',
  'KggggRRRRRRggggggK',
  'KKKKKKKKKKKKKKKKKK',
  '.KYYK........KYYK.',
  '.KKKK........KKKK.',
];

// Sky Swooper (20x14 winged retro bat-drone)
export const SWOOPER_PALETTE: Record<string, string> = {
  K: '#121024',
  P: '#7844B8',
  p: '#48247C',
  L: '#B47CF8',
  E: '#FFE048',
  R: '#FF4860',
};

export const SWOOPER_UP: PixelGrid = [
  'KKK..............KKK',
  'KLLKK..........KKLLK',
  '.KPPPKK.KKKK.KKPPPK.',
  '..KppppKPPPPKppppK..',
  '...KKKKPPLLPKKKKK...',
  '......KPEKPEK.......',
  '......KPPPPPK.......',
  '.......KPRPK........',
  '........KKK.........',
];

export const SWOOPER_DOWN: PixelGrid = [
  '........KKKK........',
  '.......KPPPPK.......',
  '......KPPLLPK.......',
  '...KKKKPEKPEKKKK....',
  '..KPPPKPPPPPKPPPK...',
  '.KLLppKKPRPKKppLLK..',
  'KppKK...KKK...KKppK.',
  'KKK.............KKK.',
];

// Spike Totem (14x18 stone & steel spikes)
export const SPIKE_PALETTE: Record<string, string> = {
  K: '#141628',
  M: '#D8E2F4',
  m: '#8A98B8',
  d: '#4A5470',
  R: '#E84454',
};

export const SPIKE_SPRITE: PixelGrid = [
  '......KK......',
  '.....KMMK.....',
  '.....KMmK.....',
  '....KMMmmK....',
  '....KMMmmK....',
  '...KMMmmdmK...',
  '..KKMMmmdmKK..',
  '.KMMKMMmmdMMK.',
  '.KMmKMMmmdMmK.',
  'KMMmKRRRRRmmdK',
  'KMMmKdddddmmdK',
  'KmmmdKdddKdddK',
  'KddddddddddddK',
  'KKKKKKKKKKKKKK',
];

// Gold Coin 4-frame spin (10x10)
export const COIN_PALETTE: Record<string, string> = {
  K: '#261810',
  Y: '#FFD838',
  L: '#FFF8B8',
  O: '#D88018',
};

export const COIN_FRAMES: PixelGrid[] = [
  [
    '..KKKKKK..',
    '.KLLYYYYK.',
    'KLYYOOYYOK',
    'KLYOYLYYOK',
    'KLYOYLYYOK',
    'KLYYOOYYOK',
    '.KYYOOOOYK',
    '..KKKKKK..',
  ],
  [
    '...KKKK...',
    '..KLYYYK..',
    '..KLYOYK..',
    '..KLYOYK..',
    '..KLYOYK..',
    '..KLYOYK..',
    '..KYYOOK..',
    '...KKKK...',
  ],
  [
    '....KK....',
    '...KLYK...',
    '...KLYK...',
    '...KLYK...',
    '...KLYK...',
    '...KLYK...',
    '...KOYK...',
    '....KK....',
  ],
  [
    '...KKKK...',
    '..KLYYYK..',
    '..KLYOYK..',
    '..KLYOYK..',
    '..KLYOYK..',
    '..KLYOYK..',
    '..KYYOOK..',
    '...KKKK...',
  ],
];

// Powerup sprites (12x12)
export const SHIELD_PALETTE: Record<string, string> = {
  K: '#101830',
  C: '#58D8FF',
  L: '#E4FCFF',
  B: '#2878D8',
};

export const SHIELD_SPRITE: PixelGrid = [
  '..KKKKKKKK..',
  '.KLLLLCCCCK.',
  'KLCCLLLLCCBK',
  'KLCLLCCLLCBK',
  'KLCLLLLCCCBK',
  '.KCCBBBBCCK.',
  '..KCCBBCCK..',
  '...KCCCCK...',
  '....KKKK....',
];

export const HEART_PALETTE: Record<string, string> = {
  K: '#24101C',
  R: '#F03854',
  L: '#FFA4B4',
  D: '#9E1834',
};

export const HEART_SPRITE: PixelGrid = [
  '.KKK..KKK.',
  'KLLRKRRRDK',
  'KLRRRRRRDK',
  'KRRRRRRRDK',
  '.KRRRRRDK.',
  '..KRRRDK..',
  '...KRDK...',
  '....KK....',
];

export const MAGNET_PALETTE: Record<string, string> = {
  K: '#181024',
  R: '#F04068',
  M: '#E8EEF8',
  S: '#98A8C8',
};

export const MAGNET_SPRITE: PixelGrid = [
  '.KKK..KKK.',
  'KMMK..KMMK',
  'KSSK..KSSK',
  'KRRK..KRRK',
  'KRRK..KRRK',
  'KRRKKKKRRK',
  '.KRRRRRRK.',
  '..KKKKKK..',
];

export const DOUBLE_STAR_PALETTE: Record<string, string> = {
  K: '#241808',
  Y: '#FFE048',
  L: '#FFFDF0',
  O: '#F08820',
};

export const DOUBLE_STAR_SPRITE: PixelGrid = [
  '....KK....',
  '...KLYK...',
  '.KKLYYYKK.',
  'KLLYYYYYOK',
  '.KYYYYOOK.',
  '..KYYOOK..',
  '.KYYKKYOK.',
  '.KK....KK.',
];

export const SLOWMO_PALETTE: Record<string, string> = {
  K: '#10182C',
  G: '#FFE068',
  C: '#78F0FF',
  B: '#3888E8',
};

export const SLOWMO_SPRITE: PixelGrid = [
  '.KKKKKKKK.',
  '.KGGGGGGK.',
  '..KCCCCK..',
  '...KCCK...',
  '...KBBK...',
  '..KBBBBK..',
  '.KGGGGGGK.',
  '.KKKKKKKK.',
];

export const TURBO_DASH_PALETTE: Record<string, string> = {
  K: '#141224',
  W: '#FFFFFF',
  Y: '#FFE848',
  O: '#FF9820',
};

export const TURBO_DASH_SPRITE: PixelGrid = [
  '....KKKK..',
  '...KWWYK..',
  '..KWWYYK..',
  '.KWWYYKK..',
  'KWWYYYYYK.',
  'KKKYYYOK..',
  '..KYYOK...',
  '.KYYOK....',
  '.KOOOK....',
  '..KKK.....',
];

// v3 Pet Companion Sprites (10x9)
export const PET_FOX_PALETTE: Record<string, string> = {
  K: '#141224',
  O: '#F07824',
  L: '#FFB858',
  W: '#FFFDF5',
};

export const PET_FOX_SPRITE: PixelGrid = [
  '.KK....KK.',
  'KOWK..KOWK',
  'KOOOKKOOOK',
  'KOLLLLLLOK',
  'KOWKLLKWOK',
  '.KOOOOOOK.',
  'KKOOWWOOK.',
  'KWWK..K.K.',
  '.KK.......',
];

export const PET_OWL_PALETTE: Record<string, string> = {
  K: '#141224',
  C: '#A8DCFF',
  W: '#F4FAFF',
  Y: '#FFE048',
  B: '#4878B8',
};

export const PET_OWL_SPRITE: PixelGrid = [
  '..KK..KK..',
  '.KCCKKCCK.',
  'KCCWWWWCCK',
  'KCWYKKYWCK',
  'KCWWYYWWCK',
  'KBCWWWWCBK',
  '.KBWWWWBK.',
  '..KYYYYK..',
  '...KKKK...',
];

export const PET_DRAGON_PALETTE: Record<string, string> = {
  K: '#141224',
  R: '#E83848',
  O: '#FF9828',
  Y: '#FFE858',
  W: '#FFFFFF',
};

export const PET_DRAGON_SPRITE: PixelGrid = [
  '.KK....KK.',
  'KYYK..KRRK',
  '.KRRKKRRWK',
  'KRRRRRRKRY',
  'KROORRRRRK',
  '.KROOORRK.',
  '..KRRRRK..',
  '..K.KK.K..',
  '..........',
];

// v5 Pet Companions: Cyber Cat (teal/neon-visor cat) & Phoenix (orange/gold bird)
export const PET_CYBER_CAT_PALETTE: Record<string, string> = {
  K: '#101424', // dark outline
  T: '#28B8C8', // teal cyber fur
  L: '#78F8F0', // bright cyan highlight
  D: '#16687C', // dark teal shade
  V: '#FF48C8', // neon magenta visor
  W: '#E8FFFF', // visor glint
};

export const PET_CYBER_CAT_SPRITE: PixelGrid = [
  '.KK....KK.',
  'KTLK..KLTK',
  'KTTTKKTTTK',
  'KTLLVVVLTK',
  'KTKVWVVKDK',
  '.KTTTTTDK.',
  'KKTDLLDDK.',
  'KLLK..K.K.',
  '.KK.......',
];

export const PET_PHOENIX_PALETTE: Record<string, string> = {
  K: '#1A101C', // dark outline
  R: '#E83828', // crimson plumage
  O: '#FF8828', // solar orange wing
  Y: '#FFE858', // golden crest & tail
  W: '#FFFDF0', // white-hot glint
};

export const PET_PHOENIX_SPRITE: PixelGrid = [
  '...KYYK...',
  '..KYYYYK..',
  'KKOORROOKK',
  'KOYOWWROYK',
  'KROOKKORK.',
  '.KROOOORK.',
  '..KRYORK..',
  '.KYYKKYYK.',
  '..KK..KK..',
];

// v3 Mini-Boss Sprites (18x14, rendered at 2x scale -> 36x28px!)
export const BOSS_BEETLE_PALETTE: Record<string, string> = {
  K: '#121324',
  M: '#586888',
  L: '#98B0D8',
  R: '#FF4858',
  Y: '#FFE048',
};

export const BOSS_BEETLE_SPRITE: PixelGrid = [
  '.....KKKKKKKK.....',
  '...KKLLLLLLMMKK...',
  '..KLLLYYLLLLMMMK..',
  '.KLLMYYYYLLMMMMMK.',
  'KLLMMMMMMMMMMMMMMK',
  'KMRRMMLLMMLLMMMMMK',
  'KMRRMMMMMMMMMMMMMK',
  'KMMMMMMMMMMMMMMMMK',
  '.KKKKKKKKKKKKKKKK.',
  '..KMMK..KMMK..KMK.',
  '.KMMK..KMMK..KMMK.',
];

export const BOSS_GOLEM_PALETTE: Record<string, string> = {
  K: '#141224',
  S: '#C87838',
  L: '#F4B868',
  D: '#783C1C',
  G: '#FFE848',
};

export const BOSS_GOLEM_SPRITE: PixelGrid = [
  '....KKKKKKKKKK....',
  '...KLLLLLLLLSSK...',
  '..KLSSSSSSSSSSDK..',
  '.KLSSGGSSSSGGSSDK.',
  '.KSSSSSSSSSSSSSDK.',
  'KKLSSDDDDDDDDSSDK.',
  'KLSLLSSGGGGSSLLSDK',
  'KLSSSSSGGGGSSSSSDK',
  'KDDSSSSSSSSSSSSDDK',
  '.KKDDSSSDDDSSSDKK.',
  '..KDDDK....KDDDK..',
  '..KKKKK....KKKKK..',
];

export const BOSS_DRONE_PALETTE: Record<string, string> = {
  K: '#101428',
  B: '#384C78',
  L: '#88A8E0',
  C: '#48F4FF',
  R: '#FF4878',
};

export const BOSS_DRONE_SPRITE: PixelGrid = [
  '......KKKKKK......',
  '...KKKLLLLLLKKK...',
  '..KLLBBBBBBBBLLK..',
  '.KLBBCCCCCCCCBBLK.',
  'KLBBCCCRRRRCCCBBKK',
  'KBBBCCCRRRRCCCBBBK',
  'KLBBCCCCCCCCBBLKK.',
  '..KLLBBBBBBBBLLK..',
  '...KKKBBBBBBKKK...',
  '....KC......CK....',
  '....KK......KK....',
];

export const BOSS_WYRM_PALETTE: Record<string, string> = {
  K: '#121028',
  P: '#9848E8',
  L: '#E898FF',
  C: '#58F0FF',
  W: '#FFFFFF',
};

export const BOSS_WYRM_SPRITE: PixelGrid = [
  '..KK..........KK..',
  '.KCCK..KKKK..KCCK.',
  'KCCPKKPLLLLPKKPCCK',
  'KCPPPPPLLLPPPPPPPK',
  '.KPPWWPPPPWWPPPPK.',
  '..KPPPPCCPPPPPPK..',
  '...KPPCCCCPPPPK...',
  '..KLLPPPPPPPPLLK..',
  '.KCCK..KKKK..KCCK.',
  '..KK..........KK..',
];

// --- Christmas Seasonal Sprites (Gift Box, Rudolph Pet, Frost Krampus Boss, Festive Hazards) ---

export const GIFT_PALETTE: Record<string, string> = {
  K: '#141224',
  R: '#E83044',
  r: '#A4182C',
  G: '#FFE05C',
  g: '#D09418',
  W: '#FFFDF5',
};

export const GIFT_SPRITE: PixelGrid = [
  '..KKK..KKK..',
  '.KGGKKKKGGK.',
  '..KGWGGWGK..',
  '.KKKKKKKKKK.',
  'KRRRRGGRRRRK',
  'KRWWRGGRRRRK',
  'KGGGGGGGGGGK',
  'KggggGGggggK',
  'KRRRRGGRRRRK',
  'KrrrrGGRrrrK',
  'KrrrrggrrrrK',
  '.KKKKKKKKKK.',
];

export const PET_REINDEER_PALETTE: Record<string, string> = {
  K: '#121324',
  A: '#F4DCA8',
  B: '#9E5830',
  b: '#6A3618',
  W: '#FFFDF5',
  R: '#FF2838',
  G: '#48C868',
};

export const PET_REINDEER_SPRITE: PixelGrid = [
  '.K.K....K.K.',
  '.KAK....KAK.',
  '..KAKKKKAK..',
  '..KBBBBBBK..',
  '.KBBWBBWBBK.',
  '.KBBKBBKBBKR',
  '.KBBBBBBBBRR',
  '..KGGGGGGK..',
  '.KBBBBBBBBK.',
  '.KbbBBBBbbK.',
  '..KK....KK..',
  '............',
];

export const BOSS_KRAMPUS_PALETTE: Record<string, string> = {
  K: '#101224',
  I: '#4898E8',
  i: '#245898',
  C: '#A8F0FF',
  R: '#E83044',
  W: '#FFFDF5',
  G: '#FFE05C',
};

export const BOSS_KRAMPUS_SPRITE: PixelGrid = [
  '.KK............KK.',
  'KGGK..KKKKKK..KGGK',
  '.KGGKKRRRRRRKKGGK.',
  '..KWWWRRRRRRWWWK..',
  '..KCCIIIIIIIIICK..',
  '.KCIIKKIIIKKIICK..',
  '.KCIIGGIIIGGIICK..',
  '.KCCIIIIIIIIICCK..',
  'KRRWWIIIIIIIIWWRRK',
  'KRIIWWRRRRRRWWIIKK',
  'KIIiiRRRRRRRRiiIIK',
  '.KIIiWWGGGGWWiIIK.',
  '..KiiiiRRRRiiiiK..',
  '..KKKiiKKKKiiKKK..',
];

export const XMAS_SPIKE_PALETTE: Record<string, string> = {
  K: '#121324',
  R: '#E83044',
  W: '#FFFDF5',
  C: '#88E0FF',
  c: '#48A8E0',
};

export const XMAS_SPIKE_SPRITE: PixelGrid = [
  '..KKK....KKK..',
  '.KWRWK..KCCCK.',
  '.KRWKK..KCcCK.',
  '..KRK....KCK..',
  '..KWK...KCCCK.',
  '..KRK..KCWWcK.',
  '..KWK..KCRRCK.',
  '.KRRRK.KCWWcK.',
  '.KWWWK.KCRRCK.',
  'KRRRRRKKWWWWKK',
  'KWWWWWWWWWWWWK',
  'KKKKKKKKKKKKKK',
];

export const XMAS_HOPPER_PALETTE: Record<string, string> = {
  K: '#121324',
  R: '#E83044',
  W: '#FFFDF5',
  B: '#C87838',
  b: '#8C4C1C',
  G: '#48D870',
};

export const XMAS_HOPPER_IDLE: PixelGrid = [
  '.....KKKK.....',
  '....KRRRRK....',
  '...KWWWWWWK...',
  '..KBBBBBBBBK..',
  '.KBBWBBBBWBBK.',
  '.KBBKBBBBKBBK.',
  '.KBBWWWWWWBBK.',
  '..KBBBGGGBBK..',
  '..KBBBRRRBBK..',
  '..KbbBBBBbbK..',
  '...KK....KK...',
  '..............',
];

export const XMAS_HOPPER_CROUCH: PixelGrid = [
  '..............',
  '....KKKKKK....',
  '...KRRRRRRK...',
  '..KWWWWWWWWK..',
  '.KBBBBBBBBBBK.',
  'KBBWBBBBBBWBBK',
  'KBBKBBBBBBKBBK',
  'KBBBWWWWWWBBBK',
  '.KBBBGGGGBBBK.',
  '.KbbBRRRRbbBK.',
  '..KKK....KKK..',
  '..............',
];

export const XMAS_SWOOPER_PALETTE: Record<string, string> = {
  K: '#121324',
  G: '#FFE05C',
  R: '#E83044',
  r: '#A4182C',
  W: '#FFFDF5',
  C: '#78E8FF',
};

export const XMAS_SWOOPER_UP: PixelGrid = [
  'KKK....KKKK....KKK',
  'KCCKK..KGGK..KKCCK',
  '.KCCCKKRRRRKKCCCK.',
  '..KCKKRWWWRRKCKK..',
  '....KRRGGGGRRK....',
  '....KRRRRRRRRK....',
  '....KrrRRRRrrK....',
  '.....KKrrrrKK.....',
  '.......KKKK.......',
];

export const XMAS_SWOOPER_DOWN: PixelGrid = [
  '.......KKKK.......',
  '......KKGGKK......',
  '....KKRRRRRRKK....',
  '..KKKRRWWWRRRKKK..',
  '.KCCKRRGGGGRRKCCK.',
  'KCCCKRRRRRRRRKCCCK',
  'KKK.KrrRRRRrrK.KKK',
  '.....KKrrrrKK.....',
  '.......KKKK.......',
];

// --- v6.0 World Odyssey Sprites (Star Coin, Abyss Kraken, Chrono Automaton, Omega Eclipse) ---

// Odyssey Star Coin (14x14 gleaming star medallion)
export const STAR_COIN_PALETTE: Record<string, string> = {
  K: '#181020',
  Y: '#FFE048',
  L: '#FFFDF0',
  O: '#F09820',
  D: '#A85410',
  C: '#78F8FF',
};

export const STAR_COIN_SPRITE: PixelGrid = [
  '....KKKKKK....',
  '..KKLLYYYYKK..',
  '.KLLYYYYYYOOK.',
  '.KLYYLYYYYOOK.',
  'KLYYLLLYYYOOOK',
  'KLYLLLLLYYOOOK',
  'KLYYLLLYYCOOOK',
  'KLYYLYLYYCOOOK',
  'KLYYLYYYLYOOOK',
  'KLYYYYYYYDOOOK',
  '.KYYYYYYDDOOK.',
  '.KOOYYYYDDDOK.',
  '..KKOODDDDKK..',
  '....KKKKKK....',
];

// World 6 Boss: Abyss Kraken (20x16, rendered at 2x -> 40x32px)
export const BOSS_KRAKEN_PALETTE: Record<string, string> = {
  K: '#0A1224',
  T: '#1888A4', // deep sea teal mantle
  L: '#58F8E8', // bioluminescent cyan glow
  D: '#0E4868', // abyssal shade
  P: '#7848B8', // purple sucker/mantle trim
  G: '#FFE058', // abyssal gold crown crest
  W: '#FFFFFF', // eye glint
};

export const BOSS_KRAKEN_SPRITE: PixelGrid = [
  '.......KKKKKK.......',
  '.....KKGLLLLGKK.....',
  '....KGTTTTTTTTGK....',
  '...KTLTTTTTTTTDDK...',
  '..KTLTTLLTTLLTTDDK..',
  '..KTTTTTTTTTTTTDDK..',
  '.KTTTPPPPPPPPPPDDTK.',
  '.KTTKWWLKKKKLWWKTDK.',
  '.KTTKLLLKKKKLLLKTDK.',
  '..KTTTTTTTTTTTTDDK..',
  '..KKPPTTTTTTPPDDKK..',
  '.KTKKPTTTTTTPKKDDTK.',
  'KTLK.KTPKKPTK..KDDTK',
  'KDK.KTLK..KTDK..KDDK',
  '.KK.KDK....KDK...KK.',
  '....KK......KK......',
];

// World 7 Boss: Chrono Automaton (19x16, rendered at 2x -> 38x32px)
export const BOSS_AUTOMATON_PALETTE: Record<string, string> = {
  K: '#181014',
  B: '#D89838', // polished brass chassis
  L: '#FFF098', // gleaming brass highlight
  D: '#784418', // dark bronze shadow
  C: '#58F8E8', // chrono furnace core
  W: '#FFFFFF', // lens glint
  R: '#E84838', // copper clock hand / gauge
};

export const BOSS_AUTOMATON_SPRITE: PixelGrid = [
  '....KK..KKK..KK....',
  '...KLLKKLLLKKLLK...',
  '..KBBBBBBBBBBBBBK..',
  '.KKBBLBBBBBBBLBBKK.',
  'KLLBBKCCCCCCKBBBDLK',
  'KDBBBKCWCCWCKBBBDDK',
  '.KKBBKCCCCCCKBBKKK.',
  '..KBBBDDDDDDBBBDK..',
  '.KKBBLBBRRBBBLBBKK.',
  'KLBBBBBRCCCRBBBBDDK',
  'KDBBBBBCWWWCBBBBDDK',
  '.KKBBBBRCCCRBBBKKK.',
  '..KDDDDDDDDDDDDDK..',
  '...KBBBK...KBBBK...',
  '..KDDDDK...KDDDDK..',
  '..KKKKKK...KKKKKK..',
];

// World 8 Final Boss: Omega Eclipse (22x18, rendered at 2x -> 44x36px)
export const BOSS_OMEGA_PALETTE: Record<string, string> = {
  K: '#0A0618',
  V: '#582098', // cosmic void armor
  M: '#D858F8', // astral magenta energy
  L: '#FF98FF', // radiant pink highlight
  G: '#FFE858', // solar eclipse gold ring
  W: '#FFFFFF', // blinding eclipse core
  C: '#78F8FF', // starlight accents
};

export const BOSS_OMEGA_SPRITE: PixelGrid = [
  '.....KK..KKKK..KK.....',
  '....KGGKKGLLGKKGGK....',
  '...KGMVVVVVVVVVVMGK...',
  '..KGMVVVGGGGGGVVVMGK..',
  '.KMVVVGGLLLLLLGGVVMGK.',
  'KMMVVGLLWWWWWWLLGVVMMK',
  'KLVVGLWWCCCCCCWWLGVVLK',
  'KMVVGLWCCWWWWCCWLGVVMK',
  'KMVVGLWCCWWWWCCWLGVVMK',
  'KLVVGLWWCCCCCCWWLGVVLK',
  'KMMVVGLLWWWWWWLLGVVMMK',
  '.KMVVVGGLLLLLLGGVVMGK.',
  '..KGMVVVGGGGGGVVVMGK..',
  '...KKMVVVMGGMVVVMKK...',
  '..KCCKVVVVVVVVVVKCCK..',
  '.KCCK.KMVVKKVVMK.KCCK.',
  '..KK...KMK..KMK...KK..',
  '........K....K........',
];

