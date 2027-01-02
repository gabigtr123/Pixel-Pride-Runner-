import { parseRoomTemplate } from '../core/tilemap.ts';
import type { ParsedRoom, RoomId, RoomTemplate } from '../core/types.ts';

/**
 * 6 Interconnected Handcrafted Citadel Rooms (2D Tile Grids).
 * Legend:
 *   # = solid beveled stone block
 *   = = one-way drop-through wooden/stone bridge
 *   ^ = iron spikes (1 HP + safe tile rescue)
 *   T = flickering 3D wall torch
 *   S = Sanctuary Shrine (checkpoint, full heal, Relic Altar)
 *   C = Soul Shard Treasure Chest
 *   R = Secret Relic Chest
 *   E = Hollow Swordsman
 *   A = Citadel Archer
 *   B = Shielded Brute
 *   K = The Sun-King Warden (2-Phase 3D Boss)
 */
const ROOM_TEMPLATES: RoomTemplate[] = [
  {
    id: 'ramparts',
    name: 'Outer Ramparts',
    subtitle: 'Citadel Perimeter · Room I',
    mapX: 0,
    mapY: 0,
    biomeTone: 'sunset',
    defaultSpawnX: 3.5,
    defaultSpawnY: 2.0,
    grid: [
      '####################################',
      '#..................................#',
      '#..................................#',
      '#.............C....................#',
      '#...........=====..................#',
      '#..................................#',
      '#......T..............T.......T....#',
      '#....................=====.........#',
      '#.............###..................#',
      '#.............###..................#',
      '#....=====....###........A.........#',
      '#.............###......=====.......#',
      '#........E......................... ',
      '#...............E.................. ',
      '####################################',
      '####################################',
    ],
    exits: [
      { side: 'right', targetRoom: 'courtyard', targetSpawnX: 2.2, targetSpawnY: 2.0 },
    ],
  },
  {
    id: 'courtyard',
    name: 'Sunken Courtyard',
    subtitle: 'Inner Bailey · Room II',
    mapX: 1,
    mapY: 0,
    biomeTone: 'sunset',
    defaultSpawnX: 2.5,
    defaultSpawnY: 2.0,
    grid: [
      '######################################',
      '#....................................#',
      '#....................................#',
      '#.................R..................#',
      '#...............=====................#',
      '#......T......................T......#',
      '#...........A.............A..........#',
      '#.........=====.........=====........#',
      '#....................................#',
      '#...................T................#',
      '#.....=====...................=====..#',
      '#....................................#',
      ' ..........E.............B.......... ',
      ' ...................E............... ',
      '##############^^^^^###################',
      '######################################',
    ],
    exits: [
      { side: 'left', targetRoom: 'ramparts', targetSpawnX: 33.5, targetSpawnY: 2.0 },
      { side: 'right', targetRoom: 'belltower', targetSpawnX: 2.2, targetSpawnY: 2.0 },
    ],
  },
  {
    id: 'belltower',
    name: 'Bell-Tower Ascent',
    subtitle: 'Watchtower Shaft · Room III',
    mapX: 2,
    mapY: 0,
    biomeTone: 'twilight',
    defaultSpawnX: 2.5,
    defaultSpawnY: 2.0,
    grid: [
      '################################',
      '#..............................#',
      '#......C.......................#',
      '#....=====............T........#',
      '#..............................#',
      '#...........=====..............#',
      '#.......................A......#',
      '#....T...............=======...#',
      '#............###...............#',
      '#............###...............#',
      '#....=====...###...=====.......#',
      '#............###...............#',
      '#.......E....###........E......#',
      ' ............###.............. ',
      ' ............###.............. ',
      '########^^^^^###^^^^^^^^^^^^^^^^',
      '################################',
    ],
    exits: [
      { side: 'left', targetRoom: 'courtyard', targetSpawnX: 35.5, targetSpawnY: 2.0 },
      { side: 'right', targetRoom: 'shrine', targetSpawnX: 2.2, targetSpawnY: 2.0 },
    ],
  },
  {
    id: 'shrine',
    name: 'Sanctuary Shrine',
    subtitle: 'Ember Checkpoint · Room IV',
    mapX: 3,
    mapY: 0,
    biomeTone: 'sanctum',
    defaultSpawnX: 2.5,
    defaultSpawnY: 2.0,
    grid: [
      '############################',
      '#..........................#',
      '#..........................#',
      '#..........................#',
      '#..........................#',
      '#.....T..............T.....#',
      '#..........................#',
      '#..........======..........#',
      '#..........................#',
      '#....T.......S........T....#',
      ' .......................... ',
      ' .......................... ',
      '############################',
      '############################',
    ],
    exits: [
      { side: 'left', targetRoom: 'belltower', targetSpawnX: 29.5, targetSpawnY: 3.0 },
      { side: 'right', targetRoom: 'wardens', targetSpawnX: 2.2, targetSpawnY: 2.0 },
    ],
  },
  {
    id: 'wardens',
    name: 'Hall of Wardens',
    subtitle: 'Royal Gauntlet · Room V',
    mapX: 4,
    mapY: 0,
    biomeTone: 'twilight',
    defaultSpawnX: 2.5,
    defaultSpawnY: 2.0,
    grid: [
      '########################################',
      '#......................................#',
      '#......................................#',
      '#..................C...................#',
      '#................=====.................#',
      '#......T........................T......#',
      '#...........A..............A...........#',
      '#.........=====..........=====.........#',
      '#......................................#',
      '#....................T.................#',
      '#......................................#',
      '#......................................#',
      ' .........B.........E.........B....... ',
      ' ..................................... ',
      '########################################',
      '########################################',
    ],
    exits: [
      { side: 'left', targetRoom: 'shrine', targetSpawnX: 25.5, targetSpawnY: 2.0 },
      { side: 'right', targetRoom: 'throne', targetSpawnX: 2.5, targetSpawnY: 2.0 },
    ],
  },
  {
    id: 'throne',
    name: 'Throne of the Sun-King',
    subtitle: 'Apex Sanctum · Boss Arena',
    mapX: 5,
    mapY: 0,
    biomeTone: 'throne',
    defaultSpawnX: 3.0,
    defaultSpawnY: 2.0,
    grid: [
      '##################################',
      '#................................#',
      '#................................#',
      '#................................#',
      '#................................#',
      '#....T..........T..........T.....#',
      '#................................#',
      '#......=====..........=====......#',
      '#................................#',
      '#................................#',
      '#................................#',
      '#................................#',
      ' ......................K........#',
      ' ...............................#',
      '##################################',
      '##################################',
    ],
    exits: [
      { side: 'left', targetRoom: 'wardens', targetSpawnX: 37.5, targetSpawnY: 2.0 },
    ],
  },
];

export const ROOM_ORDER: RoomId[] = [
  'ramparts',
  'courtyard',
  'belltower',
  'shrine',
  'wardens',
  'throne',
];

const PARSED_CACHE = new Map<RoomId, ParsedRoom>();

export function getParsedRoom(id: RoomId): ParsedRoom {
  let cached = PARSED_CACHE.get(id);
  if (!cached) {
    const tpl = ROOM_TEMPLATES.find((r) => r.id === id) ?? ROOM_TEMPLATES[0];
    cached = parseRoomTemplate(tpl);
    PARSED_CACHE.set(id, cached);
  }
  // Return shallow clone of mutable chests/shrine so each run starts fresh
  return {
    ...cached,
    chests: cached.chests.map((c) => ({ ...c })),
    shrine: cached.shrine ? { ...cached.shrine } : null,
  };
}
