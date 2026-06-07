import type {
  FurnitureCatalog,
  FurnitureCatalogItem,
  Point,
  RoomFurniture,
  RoomModel,
  ValidationResult,
} from './types';
import { decodeFloorMap, getTileKey, tileExists } from './floorMap';

export interface FootprintDimensions {
  width: number;
  height: number;
}

export function getRotatedFootprintDimensions(
  catalogItem: FurnitureCatalogItem,
  rotation: number
): FootprintDimensions {
  const normalized = ((rotation % 8) + 8) % 8;
  if (normalized === 2 || normalized === 6) {
    return { width: catalogItem.height, height: catalogItem.width };
  }
  return { width: catalogItem.width, height: catalogItem.height };
}

export function getFurnitureFootprint(
  furniture: RoomFurniture,
  catalogItem: FurnitureCatalogItem
): Point[] {
  const { width, height } = getRotatedFootprintDimensions(catalogItem, furniture.rotation);
  const footprint: Point[] = [];
  for (let dy = 0; dy < height; dy++) {
    for (let dx = 0; dx < width; dx++) {
      footprint.push({ x: furniture.x + dx, y: furniture.y + dy });
    }
  }
  return footprint;
}

export function getBlockedTiles(
  furnitureList: RoomFurniture[],
  catalog: FurnitureCatalog
): Set<string> {
  const blocked = new Set<string>();
  for (const furn of furnitureList) {
    const item = catalog[furn.catalogCode];
    if (!item || !item.blocksMovement) continue;
    for (const tile of getFurnitureFootprint(furn, item)) {
      blocked.add(getTileKey(tile.x, tile.y));
    }
  }
  return blocked;
}

export function getOccupiedTiles(
  furnitureList: RoomFurniture[],
  catalog: FurnitureCatalog
): Set<string> {
  const occupied = new Set<string>();
  for (const furn of furnitureList) {
    const item = catalog[furn.catalogCode];
    if (!item) continue;
    for (const tile of getFurnitureFootprint(furn, item)) {
      occupied.add(getTileKey(tile.x, tile.y));
    }
  }
  return occupied;
}

export function validateFurniturePlacement(
  roomModel: RoomModel,
  furnitureList: RoomFurniture[],
  catalog: FurnitureCatalog,
  newFurniture: RoomFurniture
): ValidationResult {
  const catalogItem = catalog[newFurniture.catalogCode];
  if (!catalogItem) {
    return { valid: false, reason: `Unknown furniture code: ${newFurniture.catalogCode}` };
  }

  const tiles = decodeFloorMap(roomModel.floorMap, roomModel.width, roomModel.height);
  const footprint = getFurnitureFootprint(newFurniture, catalogItem);

  for (const tile of footprint) {
    if (!tileExists(tiles, tile.x, tile.y)) {
      return { valid: false, reason: `Tile (${tile.x},${tile.y}) does not exist` };
    }
  }

  if (!catalogItem.canStack) {
    const occupied = getOccupiedTiles(furnitureList, catalog);
    for (const tile of footprint) {
      if (occupied.has(getTileKey(tile.x, tile.y))) {
        return { valid: false, reason: `Tile (${tile.x},${tile.y}) is already occupied` };
      }
    }
  }

  return { valid: true };
}
