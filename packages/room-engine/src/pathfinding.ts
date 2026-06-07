import type { FurnitureCatalog, Point, RoomFurniture, RoomModel } from './types';
import { decodeFloorMap, getTileKey, isStructurallyWalkable, tileExists } from './floorMap';
import { getBlockedTiles } from './furniture';

const NEIGHBORS = [
  { dx: 1, dy: 0 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: 0, dy: -1 },
] as const;

export function findPath(
  roomModel: RoomModel,
  furnitureList: RoomFurniture[],
  catalog: FurnitureCatalog,
  from: Point,
  to: Point
): Point[] | null {
  const tiles = decodeFloorMap(roomModel.floorMap, roomModel.width, roomModel.height);
  const blocked = getBlockedTiles(furnitureList, catalog);

  const isPassable = (x: number, y: number): boolean =>
    tileExists(tiles, x, y) &&
    isStructurallyWalkable(tiles, x, y) &&
    !blocked.has(getTileKey(x, y));

  if (!isPassable(to.x, to.y)) return null;

  const startKey = getTileKey(from.x, from.y);
  const queue: Point[][] = [[from]];
  const visited = new Set<string>([startKey]);

  while (queue.length > 0) {
    const path = queue.shift()!;
    const current = path[path.length - 1];

    if (current.x === to.x && current.y === to.y) return path;

    for (const { dx, dy } of NEIGHBORS) {
      const nx = current.x + dx;
      const ny = current.y + dy;
      const key = getTileKey(nx, ny);
      if (!visited.has(key) && isPassable(nx, ny)) {
        visited.add(key);
        queue.push([...path, { x: nx, y: ny }]);
      }
    }
  }

  return null;
}
