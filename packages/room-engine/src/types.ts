export interface RoomModel {
  id: string;
  code: string;
  name: string;
  width: number;
  height: number;
  floorMap: string;
  spawnX: number;
  spawnY: number;
  spawnDirection: number;
  wallMode: string;
}

export interface Tile {
  x: number;
  y: number;
  exists: boolean;
  walkable: boolean;
  height: number;
  raw: string;
}

export interface FurnitureCatalogItem {
  code: string;
  name: string;
  width: number;
  height: number;
  blocksMovement: boolean;
  canSit: boolean;
  canWalk: boolean;
  canStack: boolean;
  defaultDirection: number;
  spriteKey: string;
  spritePath: string;
  renderOffsetX: number;
  renderOffsetY: number;
  depthOffset: number;
  scale?: number;
  anchorX?: number;
  anchorY?: number;
}

export interface RoomFurniture {
  id: string;
  catalogCode: string;
  x: number;
  y: number;
  rotation: number;
  ownerUserId: string;
  state: number;
}

export interface AvatarState {
  userId: string;
  username: string;
  x: number;
  y: number;
  direction: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface ValidationResult {
  valid: boolean;
  reason?: string;
}

export interface IsoPosition {
  screenX: number;
  screenY: number;
}

export type FurnitureCatalog = Record<string, FurnitureCatalogItem>;
