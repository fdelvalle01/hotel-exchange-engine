import type { FurnitureCatalog, Point, RoomFurniture, RoomModel, ValidationResult } from './types';
import { decodeFloorMap, getTileKey, isStructurallyWalkable, tileExists } from './floorMap';
import { getBlockedTiles } from './furniture';

export function validateMovement(
  roomModel: RoomModel,
  furnitureList: RoomFurniture[],
  catalog: FurnitureCatalog,
  from: Point,
  to: Point
): ValidationResult {
  const tiles = decodeFloorMap(roomModel.floorMap, roomModel.width, roomModel.height);

  if (!tileExists(tiles, to.x, to.y)) {
    return { valid: false, reason: `Tile (${to.x},${to.y}) does not exist` };
  }

  if (!isStructurallyWalkable(tiles, to.x, to.y)) {
    return { valid: false, reason: `Tile (${to.x},${to.y}) is not walkable` };
  }

  const blocked = getBlockedTiles(furnitureList, catalog);
  if (blocked.has(getTileKey(to.x, to.y))) {
    return { valid: false, reason: `Tile (${to.x},${to.y}) is blocked by furniture` };
  }

  return { valid: true };
}
