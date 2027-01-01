/**
 * Handcrafted 2D Pixel-Art Sprite Compiler & Sheet Library
 * (Celeste / Dead Cells / Katana ZERO crisp 1px-outline pixel-art aesthetic)
 *
 * Compiles ASCII pixel-art matrices into cached offscreen HTMLCanvasElements
 * with pre-flipped left/right variants and warm white/gold hit-flash silhouettes.
 */

export interface CompiledSprite {
  right: HTMLCanvasElement;
  left: HTMLCanvasElement;
  flashRight: HTMLCanvasElement;
  flashLeft: HTMLCanvasElement;
  w: number;
  h: number;
  /** Anchor point in sprite pixels (feet center X, feet bottom Y). */
  anchorX: number;
  anchorY: number;
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function compileGrid(
  rows: string[],
  palette: Record<string, string>,
  anchorX: number,
  anchorY: number,
  flashColor = '#FFF2C2'
): CompiledSprite {
  const h = rows.length;
  const w = rows[0].length;

  const right = makeCanvas(w, h);
  const left = makeCanvas(w, h);
  const flashRight = makeCanvas(w, h);
  const flashLeft = makeCanvas(w, h);

  const rCtx = right.getContext('2d')!;
  const lCtx = left.getContext('2d')!;
  const frCtx = flashRight.getContext('2d')!;
  const flCtx = flashLeft.getContext('2d')!;

  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      if (!ch || ch === '.' || ch === ' ') continue;
      const col = palette[ch];
      if (!col) continue;
      rCtx.fillStyle = col;
      rCtx.fillRect(x, y, 1, 1);
      lCtx.fillStyle = col;
      lCtx.fillRect(w - 1 - x, y, 1, 1);

      frCtx.fillStyle = flashColor;
      frCtx.fillRect(x, y, 1, 1);
      flCtx.fillStyle = flashColor;
      flCtx.fillRect(w - 1 - x, y, 1, 1);
    }
  }

  return { right, left, flashRight, flashLeft, w, h, anchorX, anchorY };
}

// ============================================================================
// HERO RONIN / SHADOW-BLADE WARRIOR (24x28 crisp pixel-art character)
// ============================================================================
const HERO_PAL: Record<string, string> = {
  k: '#100a1c', // Crisp deep-indigo pixel outline
  c: '#251e3d', // Dark cloak shadow
  C: '#3d3361', // Cloak midtone
  h: '#5c508a', // Cloak highlight
  H: '#6e60a3', // Cloak upper shoulder highlight
  a: '#1a162b', // Inner tunic / pants
  g: '#d99838', // Gold trim / shoulder guard
  G: '#ffe48f', // Bright gold specular
  s: '#c72643', // Crimson scarf shadow
  S: '#ff4262', // Crimson scarf bright
  e: '#fff4b8', // Glowing visor eyes
  b: '#b8c4d9', // Blade steel
  B: '#ffffff', // Blade specular edge
  w: '#ffe885', // Sunblade energy edge
};

const HERO_IDLE_0 = [
  '........kkkk............',
  '.......kCCCck...........',
  '......kChCCCck..........',
  '......kCkeeCCk..........',
  '......kCkkkkCk..........',
  '.....kSSSkSSk...........',
  '....kSssgGGgck..........',
  '....kskCCHCCck..........',
  '.....kCCHgCCck..........',
  '.....kCCgGCCCk..........',
  '....kCCCaagCCk..kw......',
  '....kCCaaagCCk.kwB......',
  '....kCaaGGaaCkkwBk......',
  '....kCaaaaaaCkBBk.......',
  '.....kCaaaaCkggk........',
  '.....kCCaaCCk.k.........',
  '.....kCCkkCCk...........',
  '.....kCak.kCak..........',
  '.....kaak.kaak..........',
  '.....kagk.kagk..........',
  '.....kack.kack..........',
  '....kcck..kcck..........',
  '....kkkk..kkkk..........',
];

const HERO_IDLE_1 = [
  '........................',
  '........kkkk............',
  '.......kCCCck...........',
  '......kChCCCck..........',
  '......kCkeeCCk..........',
  '......kCkkkkCk..........',
  '.....kSSSkSSk...........',
  '....kSssgGGgck..........',
  '....kskCCHCCck..........',
  '.....kCCHgCCck..........',
  '.....kCCgGCCCk...kw.....',
  '....kCCCaagCCk..kwB.....',
  '....kCCaaagCCk.kwBk.....',
  '....kCaaGGaaCkkBBk......',
  '....kCaaaaaaCkggk.......',
  '.....kCaaaaCk..k........',
  '.....kCCaaCCk...........',
  '.....kCCkkCCk...........',
  '.....kCak.kCak..........',
  '.....kaak.kaak..........',
  '.....kagk.kagk..........',
  '....kcck..kcck..........',
  '....kkkk..kkkk..........',
];

const HERO_RUN_0 = [
  '...........kkkk.........',
  '..........kCCCck........',
  '.........kChCCCck.......',
  '.........kCkeeCCk.......',
  '.........kCkkkkCk.......',
  '.......kkSSSkSSk........',
  '.....kSSssgGGgck........',
  '....ksskkCCHCCck........',
  '.....kk.kCCHgCCck.......',
  '.......kCCgGCCCk........',
  '....kwkCCCaagCCk........',
  '...kwBkCCaaagCk.........',
  '..kwBk.kCaaGGaak........',
  '.kBBk...kCaaaaak........',
  '.kggk....kCCaaCk........',
  '..kk....kCak.kCak.......',
  '.......kCak...kCak......',
  '......kagk.....kagk.....',
  '.....kcck.......kcck....',
  '.....kkkk.......kkkk....',
  '........................',
  '........................',
  '........................',
];

const HERO_RUN_1 = [
  '........................',
  '..........kkkk..........',
  '.........kCCCck.........',
  '........kChCCCck........',
  '........kCkeeCCk........',
  '........kCkkkkCk........',
  '......kkSSSkSSk.........',
  '....kSSssgGGgck.........',
  '.....kkkCCHCCck.........',
  '.......kCCHgCCck........',
  '......kCCgGCCCk.........',
  '...kwkCCCaagCCk.........',
  '..kwBkCCaaagCk..........',
  '.kwBk.kCaaGGaak.........',
  '.kBk...kCaaaaak.........',
  '.kgk....kCCaaCk.........',
  '........kCakCak.........',
  '........kagkagk.........',
  '........kcckcck.........',
  '.......kkkkkkkk.........',
  '........................',
  '........................',
  '........................',
];

const HERO_RUN_2 = [
  '...........kkkk.........',
  '..........kCCCck........',
  '.........kChCCCck.......',
  '.........kCkeeCCk.......',
  '.........kCkkkkCk.......',
  '.......kkSSSkSSk........',
  '.....kSSssgGGgck........',
  '....ksskkCCHCCck........',
  '.....kk.kCCHgCCck.......',
  '.......kCCgGCCCk........',
  '....kwkCCCaagCCk........',
  '...kwBkCCaaagCk.........',
  '..kwBk.kCaaGGaak........',
  '.kBBk...kCaaaaak........',
  '.kggk...kCaaCCk.........',
  '..kk...kCak..kCak.......',
  '......kagk....kCak......',
  '.....kcck......kagk.....',
  '.....kkkk.......kcck....',
  '................kkkk....',
  '........................',
  '........................',
  '........................',
];

const HERO_JUMP = [
  '.........kkkk...........',
  '........kCCCck..........',
  '.......kChCCCck.........',
  '.......kCkeeCCk.........',
  '.......kCkkkkCk.........',
  '.....kkSSSkSSk..........',
  '...kSSssgGGgck...kw.....',
  '....kkkCCHCCck..kwB.....',
  '......kCCHgCCckkwBk.....',
  '.....kCCgGCCCkkBBk......',
  '....kCCCaagCCkggk.......',
  '...kCCaaagCCk..k........',
  '...kCaaGGaaCk...........',
  '....kCaaaaCk............',
  '....kCak.kCak...........',
  '....kagk..kagk..........',
  '....kcck...kcck.........',
  '....kkkk...kkkk.........',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
];

const HERO_FALL = [
  '....k....kkkk...........',
  '...kCk..kCCCck..........',
  '..kCCckkChCCCck.........',
  '..kCCCkkCkeeCCk.........',
  '...kCCkkCkkkkCk.........',
  '....kkSSSkSSk...........',
  '....kSssgGGgck..........',
  '.....kkCCHCCck..........',
  '......kCCHgCCck.........',
  '.....kCCgGCCCk..kw......',
  '....kCCCaagCCk.kwB......',
  '....kCCaaagCCkkwBk......',
  '.....kCaaGGaaCkBk.......',
  '.....kCaaaaaaCkgk.......',
  '......kCak.kCak.........',
  '.....kCak...kCak........',
  '.....kagk...kagk........',
  '.....kcck...kcck........',
  '.....kkkk...kkkk........',
  '........................',
  '........................',
  '........................',
  '........................',
];

const HERO_SLIDE = [
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '.....kkkk...............',
  '....kCCCck..............',
  '...kChCCCck.............',
  '...kCkeeCCk.............',
  '..kSSSkkkkCk............',
  '.kSssgGGgCCck...........',
  '..kkCCHgCCCCck..........',
  '...kCCaaGGaaaCkk........',
  '...kCaaaaaaaaaagkk......',
  '....kCaaaaaaaagccck.....',
  '.....kkkkkkkkkkkkkk.....',
  '........................',
  '........................',
  '........................',
];

const HERO_SLASH = [
  '.........kkkk...........',
  '........kCCCck....kkw...',
  '.......kChCCCck..kwBB...',
  '.......kCkeeCCk.kwBBw...',
  '.......kCkkkkCk.kBBw....',
  '.....kkSSSkSSk.kBBw.....',
  '...kSSssgGGgckkBBw......',
  '....kkkCCHCCckBBw.......',
  '......kCCHgCCkggk.......',
  '.....kCCgGCCCk..k.......',
  '....kCCCaagCCk..........',
  '....kCCaaagCCk..........',
  '....kCaaGGaaCk..........',
  '.....kCaaaaCk...........',
  '.....kCCkkCCk...........',
  '....kCak..kCak..........',
  '...kCak....kCak.........',
  '...kagk.....kagk........',
  '..kcck......kcck........',
  '..kkkk......kkkk........',
  '........................',
  '........................',
  '........................',
];

// ============================================================================
// SENTINEL DRONE (18x18 obsidian-gold floating construct with crimson eye)
// ============================================================================
const DRONE_PAL: Record<string, string> = {
  k: '#0c0814',
  d: '#272038',
  m: '#493c66',
  l: '#7d6aa3',
  g: '#d99838',
  G: '#ffe48f',
  r: '#c7244a',
  R: '#ff4f73',
  w: '#fff2cc',
};

const DRONE_0 = [
  '.......kkkk.......',
  '......kgGGgk......',
  '.....kdmllmdk.....',
  '..kkkdmddddmdkkk..',
  '.kggkdmrRRrmdkggk.',
  'kGggkdmRwWRmdkggGk',
  '.kggkdmrRRrmdkggk.',
  '..kkkdmddddmdkkk..',
  '.....kdmllmdk.....',
  '......kdmmdk......',
  '.......kggk.......',
  '........kk........',
];

const DRONE_1 = [
  '.......kkkk.......',
  '......kgGGgk......',
  '.kkk.kdmllmdk.kkk.',
  'kGggkdmddddmdkggGk',
  '.kggkdmrRRrmdkggk.',
  '..kkkdmRwWRmdkkk..',
  '.....kdmrRRrmdk...',
  '.....kdmddddmdk...',
  '......kdmllmdk....',
  '.......kgggk......',
  '........kkk.......',
  '..................',
];

// ============================================================================
// ARMORED SCARAB (22x15 bronze-crimson horned beetle)
// ============================================================================
const SCARAB_PAL: Record<string, string> = {
  k: '#100814',
  d: '#3d1c29',
  m: '#753139',
  l: '#b85442',
  g: '#e89d4c',
  G: '#ffe08a',
  r: '#ff3b5c',
  w: '#fff5cc',
};

const SCARAB_0 = [
  '........kkkkkkk.......',
  '......kkllggGllkk.....',
  '....kkllmmmmmmlllkk...',
  '...klmddddmmmmmmmmlk..',
  '.kkdmrRwddmmmmddddmdk.',
  'kGgkdrRrddmmmmddddmdk.',
  '.kkddmddddmmmmddddmdk.',
  '...kdddddddddddddddk..',
  '....kkkkkkkkkkkkkkk...',
  '...kdk..kdk..kdk..kdk.',
  '..kdk...kdk...kdk..kdk',
  '..kk....kk....kk....kk',
];

const SCARAB_1 = [
  '........kkkkkkk.......',
  '......kkllggGllkk.....',
  '....kkllmmmmmmlllkk...',
  '...klmddddmmmmmmmmlk..',
  '.kkdmrRwddmmmmddddmdk.',
  'kGgkdrRrddmmmmddddmdk.',
  '.kkddmddddmmmmddddmdk.',
  '...kdddddddddddddddk..',
  '....kkkkkkkkkkkkkkk...',
  '....kdk..kdk..kdk..kdk',
  '.....kdk..kdk..kdk..kk',
  '.....kk...kk...kk.....',
];

// ============================================================================
// ASTRAL GOLEM & STAGE GUARDIAN BOSS (26x32 floating runic stone guardian)
// ============================================================================
const GOLEM_PAL: Record<string, string> = {
  k: '#0b0814',
  d: '#211c33',
  m: '#3f365c',
  l: '#6f6196',
  g: '#d99838',
  G: '#ffe48f',
  c: '#ff4268',
  C: '#ff9eb5',
  w: '#ffffff',
};

const GOLEM_0 = [
  '..........kkkkkk..........',
  '.........kgGGGGgk.........',
  '........kdmllllmdk........',
  '.......kdmddkkddmdk.......',
  '.......kdmckwwkcmdk.......',
  '.......kdmdkkkkdmdk.......',
  '....kk..kdmllllmdk..kk....',
  '...kgGk..kkddddkk..kGgk...',
  '..kdmmdk.kdmllmdk.kdmmdk..',
  '..kdmmdkkdmmggmmdkkdmmdk..',
  '..kddddkdmcCwwCcmdkddddk..',
  '...kkkk.dmcCwwCcmd.kkkk...',
  '........kdmcCCcmdk........',
  '........kdmmggmmdk........',
  '........kdmllllmdk........',
  '.........kdmddmdk.........',
  '.........kdmddmdk.........',
  '..........kdmmdk..........',
  '.........kdk..kdk.........',
  '.........kk....kk.........',
];

const GOLEM_1 = [
  '..........kkkkkk..........',
  '.........kgGGGGgk.........',
  '........kdmllllmdk........',
  '.......kdmddkkddmdk.......',
  '.......kdmckwwkcmdk.......',
  '...kk..kdmdkkkkdmdk..kk...',
  '..kgGk..kdmllllmdk..kGgk..',
  '.kdmmdk..kkddddkk..kdmmdk.',
  '.kdmmdk..kdmllmdk..kdmmdk.',
  '.kddddk.kdmmggmmdk.kddddk.',
  '..kkkk..dmcCwwCcmd..kkkk..',
  '........dmcCwwCcmd........',
  '........kdmcCCcmdk........',
  '........kdmmggmmdk........',
  '........kdmllllmdk........',
  '.........kdmddmdk.........',
  '..........kdmmdk..........',
  '.........kdk..kdk.........',
  '........kdk....kdk........',
  '........kk......kk........',
];

// ============================================================================
// LIGHT SHARD (8x12 glowing crystal diamond)
// ============================================================================
const SHARD_PAL: Record<string, string> = {
  k: '#3d2214',
  g: '#f5a638',
  G: '#ffe885',
  w: '#ffffff',
};

const SHARD_0 = [
  '...kk...',
  '..kGgk..',
  '.kGwGgk.',
  'kGwwGGgk',
  'kGwwGGgk',
  '.kGwGgk.',
  '..kGGk..',
  '...kk...',
];

const SHARD_1 = [
  '...kk...',
  '..kGgk..',
  '.kGwwgk.',
  'kGwwwGgk',
  'kGwwGGgk',
  '.kGwGgk.',
  '..kGgk..',
  '...kk...',
];

// ============================================================================
// BRAZIER TORCH (10x16 carved stone pedestal + 3-frame pixel fire)
// ============================================================================
const BRAZIER_PAL: Record<string, string> = {
  k: '#120a18',
  d: '#3d2d3b',
  m: '#6e525c',
  l: '#a8847e',
  f: '#ff6e30',
  F: '#ffbe42',
  w: '#fff7cc',
};

const BRAZIER_0 = [
  '....ff....',
  '...fFFf...',
  '..fFwwFf..',
  '..fFwwFf..',
  '...fFFf...',
  '.kkkkkkkk.',
  '.kllllllk.',
  '..kmmmmk..',
  '...kddk...',
  '...kmmk...',
  '...kddk...',
  '..kmmmmk..',
  '.kddddddk.',
  '.kkkkkkkk.',
];

const BRAZIER_1 = [
  '.....ff...',
  '...ffFFf..',
  '..fFFwwf..',
  '..fFwwFf..',
  '...fFFf...',
  '.kkkkkkkk.',
  '.kllllllk.',
  '..kmmmmk..',
  '...kddk...',
  '...kmmk...',
  '...kddk...',
  '..kmmmmk..',
  '.kddddddk.',
  '.kkkkkkkk.',
];

const BRAZIER_2 = [
  '...ff.....',
  '..fFFff...',
  '..fwwFFf..',
  '..fFwwFf..',
  '...fFFf...',
  '.kkkkkkkk.',
  '.kllllllk.',
  '..kmmmmk..',
  '...kddk...',
  '...kmmk...',
  '...kddk...',
  '..kmmmmk..',
  '.kddddddk.',
  '.kkkkkkkk.',
];

export interface PixelSpriteLibrary {
  heroIdle: [CompiledSprite, CompiledSprite];
  heroRun: [CompiledSprite, CompiledSprite, CompiledSprite, CompiledSprite];
  heroJump: CompiledSprite;
  heroFall: CompiledSprite;
  heroSlide: CompiledSprite;
  heroSlash: CompiledSprite;
  drone: [CompiledSprite, CompiledSprite];
  scarab: [CompiledSprite, CompiledSprite];
  golem: [CompiledSprite, CompiledSprite];
  shard: [CompiledSprite, CompiledSprite];
  brazier: [CompiledSprite, CompiledSprite, CompiledSprite];
}

let cachedLib: PixelSpriteLibrary | null = null;

export function getPixelSprites(): PixelSpriteLibrary {
  if (cachedLib) return cachedLib;

  const r0 = compileGrid(HERO_RUN_0, HERO_PAL, 11, 20);
  const r1 = compileGrid(HERO_RUN_1, HERO_PAL, 11, 20);
  const r2 = compileGrid(HERO_RUN_2, HERO_PAL, 11, 20);

  cachedLib = {
    heroIdle: [
      compileGrid(HERO_IDLE_0, HERO_PAL, 10, 23),
      compileGrid(HERO_IDLE_1, HERO_PAL, 10, 23),
    ],
    heroRun: [r0, r1, r2, r1],
    heroJump: compileGrid(HERO_JUMP, HERO_PAL, 10, 18),
    heroFall: compileGrid(HERO_FALL, HERO_PAL, 10, 19),
    heroSlide: compileGrid(HERO_SLIDE, HERO_PAL, 10, 20),
    heroSlash: compileGrid(HERO_SLASH, HERO_PAL, 10, 20),
    drone: [
      compileGrid(DRONE_0, DRONE_PAL, 9, 6),
      compileGrid(DRONE_1, DRONE_PAL, 9, 6),
    ],
    scarab: [
      compileGrid(SCARAB_0, SCARAB_PAL, 11, 12),
      compileGrid(SCARAB_1, SCARAB_PAL, 11, 12),
    ],
    golem: [
      compileGrid(GOLEM_0, GOLEM_PAL, 13, 20),
      compileGrid(GOLEM_1, GOLEM_PAL, 13, 20),
    ],
    shard: [
      compileGrid(SHARD_0, SHARD_PAL, 4, 4),
      compileGrid(SHARD_1, SHARD_PAL, 4, 4),
    ],
    brazier: [
      compileGrid(BRAZIER_0, BRAZIER_PAL, 5, 14),
      compileGrid(BRAZIER_1, BRAZIER_PAL, 5, 14),
      compileGrid(BRAZIER_2, BRAZIER_PAL, 5, 14),
    ],
  };

  return cachedLib;
}
