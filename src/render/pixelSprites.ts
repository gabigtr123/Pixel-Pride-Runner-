/**
 * High-Detail Handcrafted 2D Pixel-Art Sprite Library
 * (Katana ZERO / Dead Cells / Blasphemous crisp 1px-outline pixel-art craft)
 *
 * Compiles handcrafted pixel matrices into cached offscreen canvases with
 * pre-flipped left/right variants, warm gold hit-flash silhouettes, and
 * cyan-violet Shadow Dash ghost silhouettes.
 */

export interface CompiledSprite {
  right: HTMLCanvasElement;
  left: HTMLCanvasElement;
  flashRight: HTMLCanvasElement;
  flashLeft: HTMLCanvasElement;
  dashRight: HTMLCanvasElement;
  dashLeft: HTMLCanvasElement;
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
  flashColor = '#FFF3C4',
  dashColor = '#5CE6FF'
): CompiledSprite {
  const h = rows.length;
  const w = rows[0].length;

  const right = makeCanvas(w, h);
  const left = makeCanvas(w, h);
  const flashRight = makeCanvas(w, h);
  const flashLeft = makeCanvas(w, h);
  const dashRight = makeCanvas(w, h);
  const dashLeft = makeCanvas(w, h);

  const rCtx = right.getContext('2d')!;
  const lCtx = left.getContext('2d')!;
  const frCtx = flashRight.getContext('2d')!;
  const flCtx = flashLeft.getContext('2d')!;
  const drCtx = dashRight.getContext('2d')!;
  const dlCtx = dashLeft.getContext('2d')!;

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

      drCtx.fillStyle = ch === 'k' ? '#2c1f5e' : dashColor;
      drCtx.fillRect(x, y, 1, 1);
      dlCtx.fillStyle = ch === 'k' ? '#2c1f5e' : dashColor;
      dlCtx.fillRect(w - 1 - x, y, 1, 1);
    }
  }

  return { right, left, flashRight, flashLeft, dashRight, dashLeft, w, h, anchorX, anchorY };
}

// ============================================================================
// HERO RONIN / SUNBLADE ASSASSIN (32x30 detailed pixel-art warrior)
// ============================================================================
const HERO_PAL: Record<string, string> = {
  k: '#0d0717', // Deep indigo pixel outline
  d: '#1b162e', // Deepest cloak / boot shadow
  c: '#2a2245', // Cloak shadow
  C: '#42366b', // Cloak midtone
  h: '#655699', // Cloak highlight
  H: '#8978bf', // Cloak bright rim
  a: '#141124', // Inner ninja tunic / leggings
  r: '#9e6020', // Gold bronze shadow
  g: '#e3a23b', // Gold armor trim
  G: '#fff0a6', // Gold specular gleam
  s: '#ad1b3a', // Crimson scarf shadow
  S: '#ff3b62', // Crimson scarf vivid
  e: '#fff7cc', // Glowing visor eyes
  b: '#a6b8d4', // Katana steel
  B: '#ffffff', // Katana pure gleam
  w: '#ffe073', // Sunblade energy edge
};

const HERO_IDLE_0 = [
  '...........kkkkk................',
  '.........kkHhhCCk...............',
  '........kHhCCCCcck..............',
  '........kCckkccCCk..............',
  '........kCkeeekCCk..............',
  '........kCkkkkkCCk..............',
  '.......kSSSkkSSSSk..............',
  '......kSssrgGGgSSk..............',
  '.....ksskcChhhCcck..............',
  '.....kk.kChCgGChCk..............',
  '.......kCCcgGGgCCk..............',
  '......kCCCcaaacCCk.......kw.....',
  '......kCCcaaaacCCk.....kkwB.....',
  '.....kCCcaagGgaaCk....kwBBk.....',
  '.....kCccaaaaaaacCk..kwBBk......',
  '.....kCcaaaaaaaacCkkwBBBk.......',
  '......kCcaaaaacCCk.kGggk........',
  '......kCCckkkkCCCk..kkk.........',
  '......kCCk....kCCk..............',
  '......kCak....kCak..............',
  '......kaak....kaak..............',
  '......kagk....kagk..............',
  '......kack....kack..............',
  '.....kddck...kddck..............',
  '.....kkkkk...kkkkk..............',
];

const HERO_IDLE_1 = [
  '................................',
  '...........kkkkk................',
  '.........kkHhhCCk...............',
  '........kHhCCCCcck..............',
  '........kCckkccCCk..............',
  '........kCkeeekCCk..............',
  '........kCkkkkkCCk..............',
  '.......kSSSkkSSSSk..............',
  '......kSssrgGGgSSk..............',
  '.....ksskcChhhCcck..............',
  '.....kk.kChCgGChCk..............',
  '.......kCCcgGGgCCk........kw....',
  '......kCCCcaaacCCk......kkwB....',
  '......kCCcaaaacCCk.....kwBBk....',
  '.....kCCcaagGgaaCk...kkwBBk.....',
  '.....kCccaaaaaaacCk.kwBBBk......',
  '......kCcaaaaacCCk..kGggk.......',
  '......kCCckkkkCCCk...kkk........',
  '......kCCk....kCCk..............',
  '......kCak....kCak..............',
  '......kaak....kaak..............',
  '......kagk....kagk..............',
  '......kack....kack..............',
  '.....kddck...kddck..............',
  '.....kkkkk...kkkkk..............',
];

const HERO_RUN_0 = [
  '..............kkkkk.............',
  '............kkHhhCCk............',
  '...........kHhCCCCcck...........',
  '...........kCckkccCCk...........',
  '...........kCkeeekCCk...........',
  '...........kCkkkkkCCk...........',
  '.........kkSSSkkSSSSk...........',
  '.......kSSSssrgGGgSSk...........',
  '.....kSsskkcChhhCcck............',
  '......kkk.kChCgGChCk............',
  '.........kCCcgGGgCCk............',
  '.....kw.kCCCcaaacCCk............',
  '....kwBkkCCcaaaacCk.............',
  '...kwBBk.kCcaagGgaak............',
  '..kwBBk..kCccaaaaaac............',
  '.kwBBk....kCcaaaaacCk...........',
  '.kGgk......kCCk..kCCk...........',
  '..kk......kCak....kCak..........',
  '.........kagk......kagk.........',
  '........kddck.......kddck.......',
  '........kkkkk.......kkkkk.......',
  '................................',
  '................................',
  '................................',
  '................................',
];

const HERO_RUN_1 = [
  '................................',
  '.............kkkkk..............',
  '...........kkHhhCCk.............',
  '..........kHhCCCCcck............',
  '..........kCckkccCCk............',
  '..........kCkeeekCCk............',
  '..........kCkkkkkCCk............',
  '........kkSSSkkSSSSk............',
  '......kSSSssrgGGgSSk............',
  '.......kkkcChhhCcck.............',
  '.........kChCgGChCk.............',
  '....kw..kCCcgGGgCCk.............',
  '...kwBkkCCCcaaacCCk.............',
  '..kwBBk.kCCcaaaacCk.............',
  '.kwBBk...kCcaagGgaak............',
  '.kBBk....kCccaaaaack............',
  '.kGk......kCCaaaacCk............',
  '..k........kCak.kCak............',
  '...........kagk.kagk............',
  '..........kddckkddck............',
  '..........kkkkkkkkkk............',
  '................................',
  '................................',
  '................................',
  '................................',
];

const HERO_RUN_2 = [
  '..............kkkkk.............',
  '............kkHhhCCk............',
  '...........kHhCCCCcck...........',
  '...........kCckkccCCk...........',
  '...........kCkeeekCCk...........',
  '...........kCkkkkkCCk...........',
  '.........kkSSSkkSSSSk...........',
  '.......kSSSssrgGGgSSk...........',
  '.....kSsskkcChhhCcck............',
  '......kkk.kChCgGChCk............',
  '.........kCCcgGGgCCk............',
  '.....kw.kCCCcaaacCCk............',
  '....kwBkkCCcaaaacCk.............',
  '...kwBBk.kCcaagGgaak............',
  '..kwBBk..kCccaaaaaac............',
  '.kwBBk....kCcaaaaacCk...........',
  '.kGgk.....kCCk...kCCk...........',
  '..kk.....kagk.....kCak..........',
  '........kddck......kagk.........',
  '........kkkkk......kddck........',
  '...................kkkkk........',
  '................................',
  '................................',
  '................................',
  '................................',
];

const HERO_JUMP = [
  '............kkkkk...............',
  '..........kkHhhCCk..............',
  '.........kHhCCCCcck.............',
  '.........kCckkccCCk.............',
  '.........kCkeeekCCk.......kw....',
  '.........kCkkkkkCCk.....kkwB....',
  '.......kkSSSkkSSSSk....kwBBk....',
  '.....kSSSssrgGGgSSk...kwBBk.....',
  '......kkkcChhhCcck...kwBBk......',
  '........kChCgGChCk..kwBBk.......',
  '.......kCCcgGGgCCk.kGggk........',
  '......kCCCcaaacCCk..kkk.........',
  '.....kCCCcaaaacCCk..............',
  '.....kCCcaagGgaaCk..............',
  '......kCcaaaaaacCk..............',
  '......kCak....kCak..............',
  '.....kagk......kagk.............',
  '.....kddk.......kddk............',
  '.....kkkk.......kkkk............',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
];

const HERO_FALL = [
  '....kk......kkkkk...............',
  '...kCCk...kkHhhCCk..............',
  '..kChCCk.kHhCCCCcck.............',
  '..kCCCcckkCckkccCCk.............',
  '...kCCCcckCkeeekCCk.............',
  '....kCCcckCkkkkkCCk.............',
  '.....kkSSSkkSSSSk...............',
  '.....kSssrgGGgSSk...............',
  '......kkcChhhCcck...............',
  '.......kChCgGChCk.......kw......',
  '......kCCcgGGgCCk.....kkwB......',
  '.....kCCCcaaacCCk....kwBBk......',
  '.....kCCcaaaacCCk...kwBBk.......',
  '......kCcaagGgaaCk.kwBBk........',
  '......kCcaaaaaacCkkGggk.........',
  '.......kCak..kCak..kkk..........',
  '......kCak....kCak..............',
  '......kagk....kagk..............',
  '......kddk....kddk..............',
  '......kkkk....kkkk..............',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
];

const HERO_SLIDE = [
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '......kkkkk.....................',
  '....kkHhhCCk....................',
  '...kHhCCCCcck...................',
  '...kCckkccCCk...................',
  '..kSSSkeeekCCk..................',
  '.kSssrgGGgCCCck.................',
  '..kkkcChhgCCCCck................',
  '....kCCcaagGgaacCkk.............',
  '....kCccaaaaaaaaaagkk...........',
  '.....kCcaaaaaaaaaagddck.........',
  '......kkkkkkkkkkkkkkkkk.........',
  '................................',
  '................................',
  '................................',
  '................................',
];

// Combo Hit 1: Wide forward overhead cleave
const HERO_SLASH_0 = [
  '............kkkkk.......kkww....',
  '..........kkHhhCCk....kkwBBw....',
  '.........kHhCCCCcck..kwBBBw.....',
  '.........kCckkccCCk.kwBBBw......',
  '.........kCkeeekCCkkwBBBw.......',
  '.........kCkkkkkCCkwBBBw........',
  '.......kkSSSkkSSSSkBBBw.........',
  '.....kSSSssrgGGgSSkGgk..........',
  '......kkkcChhhCcck.kk...........',
  '........kChCgGChCk..............',
  '.......kCCcgGGgCCk..............',
  '......kCCCcaaacCCk..............',
  '......kCCcaagGgaCk..............',
  '.......kCcaaaaacCk..............',
  '.......kCCkkkkCCCk..............',
  '......kCak....kCak..............',
  '.....kCak......kCak.............',
  '.....kagk.......kagk............',
  '....kddck.......kddck...........',
  '....kkkkk.......kkkkk...........',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
];

// Combo Hit 2: Rising upward slash
const HERO_SLASH_1 = [
  '............kkkkk...............',
  '..........kkHhhCCk..............',
  '.........kHhCCCCcck.............',
  '.........kCckkccCCk.............',
  '.........kCkeeekCCk.............',
  '.........kCkkkkkCCk.............',
  '.......kkSSSkkSSSSk.............',
  '.....kSSSssrgGGgSSk.............',
  '......kkkcChhhCcck..kk..........',
  '........kChCgGChCk.kGgk.........',
  '.......kCCcgGGgCCkkwBBBk........',
  '......kCCCcaaacCCk.kwBBBw.......',
  '......kCCcaagGgaCk..kwBBBw......',
  '.......kCcaaaaacCk...kwBBBw.....',
  '.......kCCkkkkCCCk....kkwBBw....',
  '......kCak....kCak......kkww....',
  '.....kCak......kCak.............',
  '.....kagk.......kagk............',
  '....kddck.......kddck...........',
  '....kkkkk.......kkkkk...........',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
];

// Shadow Dash horizontal blade thrust
const HERO_DASH = [
  '................................',
  '................................',
  '................................',
  '................................',
  '.............kkkkk..............',
  '...........kkHhhCCk.............',
  '..........kHhCCCCcck............',
  '..........kCckkccCCk............',
  '....kkkkkkCkeeekCCk.............',
  '..kSSSSSSSkkkkkkCCk..kkkkkkkkww.',
  '.kSsssssrgGGgCCCCCkkGgwBBBBBBBBw',
  '..kkkkkkcChhhCCCCCk..kkkkkkkkww.',
  '.......kCCcgGGgaaCk.............',
  '......kCCcaaaaaacCk.............',
  '.....kCak......kCak.............',
  '....kddk........kddk............',
  '....kkkk........kkkk............',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
];

// ============================================================================
// SENTINEL DRONE (22x16 obsidian-gold floating construct with split wing blades)
// ============================================================================
const DRONE_PAL: Record<string, string> = {
  k: '#0b0714',
  d: '#241d36',
  m: '#493c69',
  l: '#7e6ca8',
  g: '#d99838',
  G: '#ffe48f',
  r: '#b81d42',
  R: '#ff4268',
  w: '#fff5cc',
};

const DRONE_0 = [
  '.........kkkk.........',
  '........kgGGgk........',
  '.......kdmllmdk.......',
  '..kkkkkdmddddmdkkkkk..',
  '.kGgggkdmrRRrmdkgggGk.',
  'kGGgggkdmRwWRmdkgggGGk',
  '.kGgggkdmrRRrmdkgggGk.',
  '..kkkkkdmddddmdkkkkk..',
  '.......kdmllmdk.......',
  '........kdmmdk........',
  '........kggGgk........',
  '.........krrk.........',
  '..........kk..........',
];

const DRONE_1 = [
  '.........kkkk.........',
  '........kgGGgk........',
  '.kkkk..kdmllmdk..kkkk.',
  'kGGggkkdmddddmdkkggGGk',
  '.kGgggkdmrRRrmdkgggGk.',
  '..kkkkkdmRwWRmdkkkkk..',
  '.......kdmrRRrmdk.....',
  '.......kdmddddmdk.....',
  '........kdmllmdk......',
  '........kggGggk.......',
  '.........kRRrk........',
  '..........kkk.........',
  '......................',
];

// ============================================================================
// ARMORED SCARAB (26x16 bronze-crimson war-beetle with glowing magma fissures)
// ============================================================================
const SCARAB_PAL: Record<string, string> = {
  k: '#0e0714',
  d: '#361826',
  m: '#6e2d38',
  l: '#b34e40',
  g: '#e89d4c',
  G: '#ffe48f',
  r: '#ff3b5c',
  w: '#fff5cc',
};

const SCARAB_0 = [
  '..........kkkkkkkk........',
  '.......kkkllggGGllkkk.....',
  '.....kkllmmmmlmmmmmllkk...',
  '....klmdddrRdmddddmmmllk..',
  '..kkdmrRwwddmmmmdddrRmdk..',
  'kGGgkdrRrrddmmmmdddddmmdk.',
  '..kkddmdddddmmmmdddddmmdk.',
  '....kddddddddddddddddddk..',
  '.....kkkkkkkkkkkkkkkkkk...',
  '....kdk..kdk...kdk..kdk...',
  '...kdk...kdk....kdk..kdk..',
  '...kk....kk.....kk....kk..',
];

const SCARAB_1 = [
  '..........kkkkkkkk........',
  '.......kkkllggGGllkkk.....',
  '.....kkllmmmmlmmmmmllkk...',
  '....klmdddrRdmddddmmmllk..',
  '..kkdmrRwwddmmmmdddrRmdk..',
  'kGGgkdrRrrddmmmmdddddmmdk.',
  '..kkddmdddddmmmmdddddmmdk.',
  '....kddddddddddddddddddk..',
  '.....kkkkkkkkkkkkkkkkkk...',
  '.....kdk..kdk...kdk..kdk..',
  '......kdk..kdk...kdk..kk..',
  '......kk...kk....kk.......',
];

// ============================================================================
// ASTRAL GOLEM & STAGE GUARDIAN BOSS (30x24 floating crowned runic guardian)
// ============================================================================
const GOLEM_PAL: Record<string, string> = {
  k: '#0a0714',
  d: '#1e1933',
  m: '#3d345c',
  l: '#72639c',
  g: '#d99838',
  G: '#ffe896',
  c: '#ff3b60',
  C: '#ff9eb5',
  w: '#ffffff',
};

const GOLEM_0 = [
  '...........k..kk..k...........',
  '..........kGkkGGkkGk..........',
  '..........kgGGGGGGgk..........',
  '.........kdmllllllmdk.........',
  '........kdmddkkkkddmdk........',
  '........kdmckwwwwkcmdk........',
  '........kdmdkkkkkkdmdk........',
  '....kkk..kdmllllllmdk..kkk....',
  '...kgGGk..kkddddddkk..kGGgk...',
  '..kdmllmdk.kdmllmdk.kdmllmdk..',
  '..kdmmmmmdkdmmggmmdkdmmmmmdk..',
  '..kddddddkdmcCwwCcmdkddddddk..',
  '...kkkkkk.dmcCwwCcmd.kkkkkk...',
  '..........kdmcCCcmdk..........',
  '..........kdmmggmmdk..........',
  '..........kdmllllmdk..........',
  '...........kdmddmdk...........',
  '...........kdmddmdk...........',
  '..........kdm.kk.mdk..........',
  '..........kdk....kdk..........',
  '..........kk......kk..........',
];

const GOLEM_1 = [
  '...........k..kk..k...........',
  '..........kGkkGGkkGk..........',
  '..........kgGGGGGGgk..........',
  '.........kdmllllllmdk.........',
  '........kdmddkkkkddmdk........',
  '........kdmckwwwwkcmdk........',
  '...kkk..kdmdkkkkkkdmdk..kkk...',
  '..kgGGk..kdmllllllmdk..kGGgk..',
  '.kdmllmdk..kkddddddkk..kdmllmd',
  '.kdmmmmmdk.kdmllmdk.kdmmmmmdk.',
  '.kddddddk.kdmmggmmdk.kddddddk.',
  '..kkkkkk..dmcCwwCcmd..kkkkkk..',
  '..........dmcCwwCcmd..........',
  '..........kdmcCCcmdk..........',
  '..........kdmmggmmdk..........',
  '..........kdmllllmdk..........',
  '...........kdmddmdk...........',
  '..........kdm.kk.mdk..........',
  '.........kdk......kdk.........',
  '.........kk........kk.........',
  '..............................',
];

// ============================================================================
// LIGHT SHARD (10x10 glowing faceted crystal)
// ============================================================================
const SHARD_PAL: Record<string, string> = {
  k: '#301a10',
  g: '#f09c32',
  G: '#ffe885',
  w: '#ffffff',
};

const SHARD_0 = [
  '....kk....',
  '...kGgk...',
  '..kGwGgk..',
  '.kGwwGGgk.',
  'kGwwwGGGgk',
  'kGwwwGGGgk',
  '.kGwwGGgk.',
  '..kGwGgk..',
  '...kGGk...',
  '....kk....',
];

const SHARD_1 = [
  '....kk....',
  '...kGgk...',
  '..kGwwgk..',
  '.kGwwwGgk.',
  'kGwwwwGGgk',
  'kGwwwGGGgk',
  '.kGwwGGgk.',
  '..kGwGgk..',
  '...kGgk...',
  '....kk....',
];

// ============================================================================
// CARVED STONE BRAZIER (12x18 tall flickering pixel flame + fluted pedestal)
// ============================================================================
const BRAZIER_PAL: Record<string, string> = {
  k: '#100816',
  d: '#382938',
  m: '#6b4f5a',
  l: '#a8847e',
  f: '#ff6629',
  F: '#ffbf3f',
  w: '#fff9d6',
};

const BRAZIER_0 = [
  '.....ff.....',
  '....fFFf....',
  '...fFFwwf...',
  '..fFFwwwFf..',
  '..fFwwwwFf..',
  '...fFFFFf...',
  '.kkkkkkkkkk.',
  '.kllllllllk.',
  '..kmmmmmmk..',
  '...kddddk...',
  '....kmmk....',
  '....kddk....',
  '....kmmk....',
  '...kddddk...',
  '..kmmmmmmk..',
  '.kddddddddk.',
  '.kkkkkkkkkk.',
];

const BRAZIER_1 = [
  '......ff....',
  '....ffFFf...',
  '...fFFwwFf..',
  '..fFFwwwFf..',
  '..fFwwwwFf..',
  '...fFFFFf...',
  '.kkkkkkkkkk.',
  '.kllllllllk.',
  '..kmmmmmmk..',
  '...kddddk...',
  '....kmmk....',
  '....kddk....',
  '....kmmk....',
  '...kddddk...',
  '..kmmmmmmk..',
  '.kddddddddk.',
  '.kkkkkkkkkk.',
];

const BRAZIER_2 = [
  '....ff......',
  '...fFFff....',
  '..fFwwFFFf..',
  '..fFwwwwFf..',
  '..fFFwwwFf..',
  '...fFFFFf...',
  '.kkkkkkkkkk.',
  '.kllllllllk.',
  '..kmmmmmmk..',
  '...kddddk...',
  '....kmmk....',
  '....kddk....',
  '....kmmk....',
  '...kddddk...',
  '..kmmmmmmk..',
  '.kddddddddk.',
  '.kkkkkkkkkk.',
];

// ============================================================================
// HANGING WROUGHT-IRON LANTERN (8x12 for temple porticos & bridges)
// ============================================================================
const LANTERN_PAL: Record<string, string> = {
  k: '#0e0716',
  m: '#4a3d59',
  F: '#ffbf47',
  w: '#fff8d6',
};

const LANTERN_0 = [
  '...kk...',
  '..kmmk..',
  '.kkkkkk.',
  '.kFwwFk.',
  '.kFwwFk.',
  '.kFFFFk.',
  '.kkkkkk.',
  '..kmmk..',
  '...kk...',
];

export interface PixelSpriteLibrary {
  heroIdle: [CompiledSprite, CompiledSprite];
  heroRun: [CompiledSprite, CompiledSprite, CompiledSprite, CompiledSprite, CompiledSprite, CompiledSprite];
  heroJump: CompiledSprite;
  heroFall: CompiledSprite;
  heroSlide: CompiledSprite;
  heroSlash: [CompiledSprite, CompiledSprite];
  heroDash: CompiledSprite;
  drone: [CompiledSprite, CompiledSprite];
  scarab: [CompiledSprite, CompiledSprite];
  golem: [CompiledSprite, CompiledSprite];
  shard: [CompiledSprite, CompiledSprite];
  brazier: [CompiledSprite, CompiledSprite, CompiledSprite];
  lantern: CompiledSprite;
}

let cachedLib: PixelSpriteLibrary | null = null;

export function getPixelSprites(): PixelSpriteLibrary {
  if (cachedLib) return cachedLib;

  const r0 = compileGrid(HERO_RUN_0, HERO_PAL, 14, 21);
  const r1 = compileGrid(HERO_RUN_1, HERO_PAL, 14, 21);
  const r2 = compileGrid(HERO_RUN_2, HERO_PAL, 14, 21);

  cachedLib = {
    heroIdle: [
      compileGrid(HERO_IDLE_0, HERO_PAL, 12, 25),
      compileGrid(HERO_IDLE_1, HERO_PAL, 12, 25),
    ],
    heroRun: [r0, r1, r2, r1, r0, r2],
    heroJump: compileGrid(HERO_JUMP, HERO_PAL, 13, 19),
    heroFall: compileGrid(HERO_FALL, HERO_PAL, 13, 20),
    heroSlide: compileGrid(HERO_SLIDE, HERO_PAL, 12, 21),
    heroSlash: [
      compileGrid(HERO_SLASH_0, HERO_PAL, 13, 20),
      compileGrid(HERO_SLASH_1, HERO_PAL, 13, 20),
    ],
    heroDash: compileGrid(HERO_DASH, HERO_PAL, 14, 17),
    drone: [
      compileGrid(DRONE_0, DRONE_PAL, 11, 7),
      compileGrid(DRONE_1, DRONE_PAL, 11, 7),
    ],
    scarab: [
      compileGrid(SCARAB_0, SCARAB_PAL, 13, 12),
      compileGrid(SCARAB_1, SCARAB_PAL, 13, 12),
    ],
    golem: [
      compileGrid(GOLEM_0, GOLEM_PAL, 15, 21),
      compileGrid(GOLEM_1, GOLEM_PAL, 15, 21),
    ],
    shard: [
      compileGrid(SHARD_0, SHARD_PAL, 5, 5),
      compileGrid(SHARD_1, SHARD_PAL, 5, 5),
    ],
    brazier: [
      compileGrid(BRAZIER_0, BRAZIER_PAL, 6, 17),
      compileGrid(BRAZIER_1, BRAZIER_PAL, 6, 17),
      compileGrid(BRAZIER_2, BRAZIER_PAL, 6, 17),
    ],
    lantern: compileGrid(LANTERN_0, LANTERN_PAL, 4, 0),
  };

  return cachedLib;
}
