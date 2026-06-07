export type {
  AvatarState,
  FurnitureCatalog,
  FurnitureCatalogItem,
  IsoPosition,
  Point,
  RoomFurniture,
  RoomModel,
  Tile,
  ValidationResult,
} from './types';
export {
  decodeFloorMap,
  getTileAt,
  getTileKey,
  isStructurallyWalkable,
  tileExists,
} from './floorMap';
export {
  getBlockedTiles,
  getFurnitureFootprint,
  getOccupiedTiles,
  getRotatedFootprintDimensions,
  validateFurniturePlacement,
  type FootprintDimensions,
} from './furniture';
export { validateMovement } from './movement';
export { findPath } from './pathfinding';
export { calculateDepth, calculateIsoPosition, TILE_HEIGHT, TILE_WIDTH } from './isometric';
