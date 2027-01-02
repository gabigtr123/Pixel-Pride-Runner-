import type {
  ChestState,
  EnemySpawn,
  ParsedRoom,
  RelicId,
  RoomTemplate,
  ShrineState,
  TileKind,
  TorchProp,
} from './types.ts';

/**
 * Parses an ASCII room template (top-to-bottom strings) into a bottom-up 2D tile grid
 * where world Y=0 is the bottom row and each tile is 1.0m x 1.0m.
 *
 * Legend:
 *   '#' = solid stone wall/floor
 *   '=' = one-way drop-through platform
 *   '^' = spike hazard
 *   'T' = wall torch light prop
 *   'S' = Sanctuary Shrine checkpoint & relic altar
 *   'C' = Treasure Chest (Soul Shards)
 *   'R' = Relic Treasure Chest
 *   'E' = Hollow Swordsman
 *   'A' = Citadel Archer
 *   'B' = Shielded Brute
 *   'K' = The Sun-King Warden (Boss)
 */
export function parseRoomTemplate(template: RoomTemplate): ParsedRoom {
  const height = template.grid.length;
  const width = template.grid[0]?.length ?? 1;
  const tiles: TileKind[] = new Array(width * height).fill('empty');
  const torches: TorchProp[] = [];
  const chests: ChestState[] = [];
  const enemySpawns: EnemySpawn[] = [];
  let shrine: ShrineState | null = null;
  let chestIdx = 0;
  let enemyIdx = 0;

  const relicRotation: RelicId[] = ['ember_edge', 'phantom_cloak', 'aegis_sigil', 'sundrinker_fang'];

  for (let row = 0; row < height; row++) {
    const wy = height - 1 - row;
    const line = template.grid[row];
    for (let x = 0; x < width; x++) {
      const ch = line[x] ?? '.';
      const idx = wy * width + x;
      if (ch === '#') {
        tiles[idx] = 'solid';
      } else if (ch === '=') {
        tiles[idx] = 'platform';
      } else if (ch === '^') {
        tiles[idx] = 'spike';
      } else if (ch === 'T') {
        torches.push({ x: x + 0.5, y: wy + 0.55 });
      } else if (ch === 'S') {
        shrine = { x: x + 0.5, y: wy, lit: true };
      } else if (ch === 'C' || ch === 'R') {
        const id = `${template.id}-chest-${chestIdx++}`;
        chests.push({
          id,
          x: x + 0.5,
          y: wy,
          opened: false,
          rewardShards: ch === 'R' ? 25 : 35,
          rewardRelic: ch === 'R' ? relicRotation[(template.mapX + chestIdx) % relicRotation.length] : undefined,
        });
      } else if (ch === 'E' || ch === 'A' || ch === 'B' || ch === 'K') {
        const kind =
          ch === 'E' ? 'swordsman' : ch === 'A' ? 'archer' : ch === 'B' ? 'brute' : 'sunking';
        enemySpawns.push({
          id: `${template.id}-enemy-${enemyIdx++}`,
          kind,
          x: x + 0.5,
          y: wy,
          patrolMinX: Math.max(1.5, x - 4.0),
          patrolMaxX: Math.min(width - 1.5, x + 4.0),
        });
      }
    }
  }

  // Snap ground entities (enemies, chests, shrine) down onto the nearest supporting floor tile
  const snapToFloor = (tx: number, startY: number): number => {
    let ty = startY;
    while (ty > 0) {
      const below = tiles[(ty - 1) * width + tx];
      if (below === 'solid' || below === 'platform') break;
      ty--;
    }
    return ty;
  };
  for (const e of enemySpawns) {
    e.y = snapToFloor(Math.floor(e.x), Math.floor(e.y));
  }
  for (const c of chests) {
    c.y = snapToFloor(Math.floor(c.x), Math.floor(c.y));
  }
  if (shrine) {
    shrine.y = snapToFloor(Math.floor(shrine.x), Math.floor(shrine.y));
  }

  return {
    id: template.id,
    name: template.name,
    subtitle: template.subtitle,
    mapX: template.mapX,
    mapY: template.mapY,
    biomeTone: template.biomeTone,
    width,
    height,
    tiles,
    torches,
    chests,
    shrine,
    enemySpawns,
    exits: template.exits,
    defaultSpawnX: template.defaultSpawnX,
    defaultSpawnY: template.defaultSpawnY,
  };
}

export function getTile(room: ParsedRoom, tx: number, ty: number): TileKind {
  if (ty < 0) return 'solid';
  if (ty >= room.height) return 'solid';
  if (tx < 0 || tx >= room.width) return 'empty';
  return room.tiles[ty * room.width + tx] ?? 'empty';
}

export function isSolidTile(room: ParsedRoom, tx: number, ty: number): boolean {
  return getTile(room, tx, ty) === 'solid';
}

export interface AabbMoveResult {
  x: number;
  y: number;
  vx: number;
  vy: number;
  grounded: boolean;
  onPlatform: boolean;
  wallTouch: -1 | 0 | 1;
  hitSpike: boolean;
}

/**
 * Rock-solid separate-axis AABB tilemap collision solver.
 * Entity origin (x, y) is bottom-center; hitbox spans [x - w/2, x + w/2] x [y, y + h].
 */
export function moveAabbInRoom(
  room: ParsedRoom,
  x: number,
  y: number,
  vx: number,
  vy: number,
  w: number,
  h: number,
  dt: number,
  dropThrough: boolean
): AabbMoveResult {
  const halfW = w * 0.5;
  const eps = 0.001;
  let nx = x + vx * dt;
  let ny = y;
  let nvx = vx;
  let nvy = vy;
  let wallTouch: -1 | 0 | 1 = 0;

  // --- 1. Horizontal Sweep ---
  const minTyH = Math.floor(ny + eps);
  const maxTyH = Math.floor(ny + h - eps);
  if (vx > 0) {
    const rightTile = Math.floor(nx + halfW);
    for (let ty = minTyH; ty <= maxTyH; ty++) {
      if (isSolidTile(room, rightTile, ty)) {
        nx = rightTile - halfW - eps;
        nvx = 0;
        wallTouch = 1;
        break;
      }
    }
  } else if (vx < 0) {
    const leftTile = Math.floor(nx - halfW);
    for (let ty = minTyH; ty <= maxTyH; ty++) {
      if (isSolidTile(room, leftTile, ty)) {
        nx = leftTile + 1 + halfW + eps;
        nvx = 0;
        wallTouch = -1;
        break;
      }
    }
  }

  // Also detect adjacent wall even when pressing into it with vx === 0
  if (wallTouch === 0) {
    const probeLeft = Math.floor(nx - halfW - 0.04);
    const probeRight = Math.floor(nx + halfW + 0.04);
    for (let ty = minTyH; ty <= maxTyH; ty++) {
      if (isSolidTile(room, probeRight, ty)) {
        wallTouch = 1;
        break;
      }
      if (isSolidTile(room, probeLeft, ty)) {
        wallTouch = -1;
        break;
      }
    }
  }

  // --- 2. Vertical Sweep ---
  const prevY = ny;
  ny = prevY + nvy * dt;
  let grounded = false;
  let onPlatform = false;

  const minTxV = Math.floor(nx - halfW + eps);
  const maxTxV = Math.floor(nx + halfW - eps);

  if (nvy <= 0) {
    const footTile = Math.floor(ny);
    for (let tx = minTxV; tx <= maxTxV; tx++) {
      const tile = getTile(room, tx, footTile);
      if (tile === 'solid') {
        ny = footTile + 1;
        nvy = 0;
        grounded = true;
        onPlatform = false;
        break;
      }
      if (tile === 'platform' && !dropThrough && prevY >= footTile + 1 - 0.14) {
        ny = footTile + 1;
        nvy = 0;
        grounded = true;
        onPlatform = true;
        break;
      }
    }
  } else {
    const headTile = Math.floor(ny + h);
    for (let tx = minTxV; tx <= maxTxV; tx++) {
      if (isSolidTile(room, tx, headTile)) {
        ny = headTile - h - eps;
        nvy = 0;
        break;
      }
    }
  }

  // --- 3. Spike Overlap Check ---
  let hitSpike = false;
  const sMinX = Math.floor(nx - halfW + 0.12);
  const sMaxX = Math.floor(nx + halfW - 0.12);
  const sMinY = Math.floor(ny + 0.05);
  const sMaxY = Math.floor(ny + 0.55);
  for (let ty = sMinY; ty <= sMaxY && !hitSpike; ty++) {
    for (let tx = sMinX; tx <= sMaxX; tx++) {
      if (getTile(room, tx, ty) === 'spike') {
        hitSpike = true;
        break;
      }
    }
  }

  return {
    x: nx,
    y: ny,
    vx: nvx,
    vy: nvy,
    grounded,
    onPlatform,
    wallTouch,
    hitSpike,
  };
}

/** Checks if there is solid floor or platform support ahead at (x, y - 0.2). */
export function hasFloorAt(room: ParsedRoom, x: number, y: number): boolean {
  const tx = Math.floor(x);
  const ty = Math.floor(y - 0.15);
  const t = getTile(room, tx, ty);
  return t === 'solid' || t === 'platform';
}
