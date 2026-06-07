import type { Tile } from './types';

export function getTileKey(x: number, y: number): string {
  return `${x},${y}`;
}

function parseTile(x: number, y: number, raw: string): Tile {
  const lower = raw.toLowerCase();
  if (lower === 'x') {
    return { x, y, exists: false, walkable: false, height: 0, raw };
  }
  if (lower === 'b') {
    return { x, y, exists: true, walkable: false, height: 0, raw };
  }
  const h = parseInt(raw, 10);
  if (!isNaN(h) && h >= 0 && h <= 9) {
    return { x, y, exists: true, walkable: true, height: h, raw };
  }
  return { x, y, exists: false, walkable: false, height: 0, raw };
}

export function decodeFloorMap(floorMap: string, width: number, height: number): Tile[][] {
  const rows = floorMap.trim().split(/\r?\n/);
  if (rows.length !== height) {
    throw new Error(`FloorMap height mismatch: expected ${height} rows, got ${rows.length}`);
  }
  const tiles: Tile[][] = [];
  for (let y = 0; y < height; y++) {
    if (rows[y].length !== width) {
      throw new Error(
        `FloorMap width mismatch at row ${y}: expected ${width}, got ${rows[y].length}`
      );
    }
    tiles[y] = [];
    for (let x = 0; x < width; x++) {
      tiles[y][x] = parseTile(x, y, rows[y][x]);
    }
  }
  return tiles;
}

export function getTileAt(tiles: Tile[][], x: number, y: number): Tile | null {
  if (y < 0 || y >= tiles.length) return null;
  if (x < 0 || x >= (tiles[y]?.length ?? 0)) return null;
  return tiles[y][x] ?? null;
}

export function tileExists(tiles: Tile[][], x: number, y: number): boolean {
  return getTileAt(tiles, x, y)?.exists ?? false;
}

export function isStructurallyWalkable(tiles: Tile[][], x: number, y: number): boolean {
  return getTileAt(tiles, x, y)?.walkable ?? false;
}
