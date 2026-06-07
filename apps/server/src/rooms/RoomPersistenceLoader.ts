import { FURNITURE_CATALOG } from '@hotel-exchange/assets-metadata';
import type {
  FurnitureCatalog,
  FurnitureCatalogItem,
  RoomFurniture,
  RoomModel,
} from '@hotel-exchange/room-engine';
import {
  listFurnitureCatalog as defaultListFurnitureCatalog,
  type FurnitureCatalogDbRow,
} from '../db/repositories/furnitureCatalogRepository';
import {
  listInventoryByUserId as defaultListInventoryByUserId,
  type InventoryDbRow,
} from '../db/repositories/inventoryRepository';
import {
  listRoomFurniture as defaultListRoomFurniture,
  type RoomFurnitureDbRow,
} from '../db/repositories/roomFurnitureRepository';
import {
  findRoomByCode as defaultFindRoomByCode,
  type RoomDbRow,
} from '../db/repositories/roomRepository';
import {
  createUserIfMissing as defaultCreateUserIfMissing,
  findUserByUsername as defaultFindUserByUsername,
  type UserDbRow,
} from '../db/repositories/userRepository';
import { createInitialFurniture } from '../data/initialRoomFurniture';
import { EXCHANGE_LOBBY_01 } from '../data/roomModels';
import type { InventoryItemRecord } from './HotelRoomService';

export type PersistenceSource = 'db' | 'memory';

export interface RoomBootstrap {
  source: PersistenceSource;
  room: RoomModel;
  catalog: FurnitureCatalog;
  roomFurniture: RoomFurniture[];
  reason?: string;
}

export interface UserBootstrap {
  source: PersistenceSource;
  sessionId: string;
  username: string;
  dbUserId?: string;
  inventory: InventoryItemRecord[];
  reason?: string;
}

export interface RoomBootstrapRepositories {
  findRoomByCode: (code: string) => Promise<RoomDbRow | null>;
  listFurnitureCatalog: () => Promise<FurnitureCatalogDbRow[]>;
  listRoomFurniture: (roomId: string) => Promise<RoomFurnitureDbRow[]>;
}

export interface UserBootstrapRepositories {
  findUserByUsername: (username: string) => Promise<UserDbRow | null>;
  createUserIfMissing: (username: string, displayName: string) => Promise<UserDbRow>;
  listInventoryByUserId: (userId: string) => Promise<InventoryDbRow[]>;
}

export interface LoadRoomBootstrapOptions {
  roomCode?: string;
  databaseEnabled?: boolean;
  requireDatabase?: boolean;
  repositories?: RoomBootstrapRepositories;
  memoryRoom?: RoomModel;
  memoryCatalog?: FurnitureCatalog;
}

export interface LoadUserBootstrapOptions {
  sessionId: string;
  username: string;
  fallbackInventory: (username: string) => InventoryItemRecord[];
  databaseEnabled?: boolean;
  requireDatabase?: boolean;
  repositories?: UserBootstrapRepositories;
}

const DEFAULT_ROOM_REPOSITORIES: RoomBootstrapRepositories = {
  findRoomByCode: defaultFindRoomByCode,
  listFurnitureCatalog: defaultListFurnitureCatalog,
  listRoomFurniture: defaultListRoomFurniture,
};

const DEFAULT_USER_REPOSITORIES: UserBootstrapRepositories = {
  findUserByUsername: defaultFindUserByUsername,
  createUserIfMissing: defaultCreateUserIfMissing,
  listInventoryByUserId: defaultListInventoryByUserId,
};

export function shouldAttemptPersistenceDatabase(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.USE_DB?.toLowerCase() === 'false') {
    return false;
  }

  return Boolean(env.DATABASE_URL) || isDatabaseRequired(env);
}

export function getPersistenceDisabledReason(env: NodeJS.ProcessEnv = process.env): string {
  if (env.USE_DB?.toLowerCase() === 'false') {
    return 'USE_DB=false';
  }

  return 'DATABASE_URL is not set';
}

export function isDatabaseRequired(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.USE_DB_REQUIRED?.toLowerCase() === 'true';
}

export function createMemoryRoomBootstrap(reason: string, options: LoadRoomBootstrapOptions = {}): RoomBootstrap {
  const room = options.memoryRoom ?? EXCHANGE_LOBBY_01;
  const catalog = options.memoryCatalog ?? FURNITURE_CATALOG;
  return {
    source: 'memory',
    room,
    catalog,
    roomFurniture: createInitialFurniture(room, catalog),
    reason,
  };
}

export function createMemoryUserBootstrap(options: LoadUserBootstrapOptions, reason: string): UserBootstrap {
  const username = sanitizeUsername(options.username, options.sessionId);
  return {
    source: 'memory',
    sessionId: options.sessionId,
    username,
    inventory: copyInventory(options.fallbackInventory(username)),
    reason,
  };
}

export async function loadRoomBootstrap(options: LoadRoomBootstrapOptions = {}): Promise<RoomBootstrap> {
  const roomCode = options.roomCode ?? EXCHANGE_LOBBY_01.code;
  const databaseEnabled = options.databaseEnabled ?? shouldAttemptPersistenceDatabase();
  const requireDatabase = options.requireDatabase ?? isDatabaseRequired();
  const repositories = options.repositories ?? DEFAULT_ROOM_REPOSITORIES;

  if (!databaseEnabled) {
    return createMemoryRoomBootstrap(getPersistenceDisabledReason(), options);
  }

  try {
    const roomRow = await repositories.findRoomByCode(roomCode);
    if (!roomRow) {
      throw new Error(`room ${roomCode} was not found`);
    }

    const catalogRows = await repositories.listFurnitureCatalog();
    if (catalogRows.length === 0) {
      throw new Error('furniture_catalog is empty');
    }

    const room = mapRoomDbRowToRoomModel(roomRow);
    const catalog = mapFurnitureCatalogDbRowsToCatalog(catalogRows);
    const roomFurnitureRows = await repositories.listRoomFurniture(room.id);
    const roomFurniture =
      roomFurnitureRows.length > 0
        ? roomFurnitureRows.map(mapRoomFurnitureDbRowToRuntime)
        : createInitialFurniture(room, catalog);

    return {
      source: 'db',
      room,
      catalog,
      roomFurniture,
    };
  } catch (error) {
    if (requireDatabase) {
      throw error;
    }

    return createMemoryRoomBootstrap(getErrorMessage(error), options);
  }
}

export async function loadUserBootstrap(options: LoadUserBootstrapOptions): Promise<UserBootstrap> {
  const databaseEnabled = options.databaseEnabled ?? shouldAttemptPersistenceDatabase();
  const requireDatabase = options.requireDatabase ?? isDatabaseRequired();
  const repositories = options.repositories ?? DEFAULT_USER_REPOSITORIES;
  const username = sanitizeUsername(options.username, options.sessionId);

  if (!databaseEnabled) {
    return createMemoryUserBootstrap({ ...options, username }, getPersistenceDisabledReason());
  }

  try {
    const existingUser = await repositories.findUserByUsername(username);
    const user = existingUser ?? await repositories.createUserIfMissing(username, username);
    const inventoryRows = await repositories.listInventoryByUserId(user.id);

    if (inventoryRows.length === 0) {
      return {
        ...createMemoryUserBootstrap({ ...options, username }, 'inventory is empty'),
        dbUserId: user.id,
      };
    }

    return {
      source: 'db',
      sessionId: options.sessionId,
      username: user.username,
      dbUserId: user.id,
      inventory: mapInventoryDbRowsToRecords(inventoryRows),
    };
  } catch (error) {
    if (requireDatabase) {
      throw error;
    }

    return createMemoryUserBootstrap({ ...options, username }, getErrorMessage(error));
  }
}

export function mapRoomDbRowToRoomModel(row: RoomDbRow): RoomModel {
  const dimensions = deriveFloorMapDimensions(row.floorMap);

  return {
    id: row.id,
    code: row.code,
    name: row.name,
    width: dimensions.width,
    height: dimensions.height,
    floorMap: row.floorMap,
    spawnX: row.spawnX,
    spawnY: row.spawnY,
    spawnDirection: row.spawnDirection,
    wallMode: 'normal',
  };
}

export function mapFurnitureCatalogDbRowsToCatalog(rows: FurnitureCatalogDbRow[]): FurnitureCatalog {
  return rows.reduce<FurnitureCatalog>((catalog, row) => {
    const item = mapFurnitureCatalogDbRowToItem(row);
    catalog[item.code] = item;
    return catalog;
  }, {});
}

export function mapFurnitureCatalogDbRowToItem(row: FurnitureCatalogDbRow): FurnitureCatalogItem {
  return {
    code: row.code,
    name: row.name,
    width: row.width,
    height: row.height,
    blocksMovement: row.blocksMovement,
    canSit: row.canSit,
    canWalk: row.canWalk,
    canStack: row.canStack,
    defaultDirection: row.defaultDirection,
    spriteKey: row.spriteKey ?? row.code,
    spritePath: row.spritePath ?? '',
    renderOffsetX: row.renderOffsetX,
    renderOffsetY: row.renderOffsetY,
    depthOffset: row.depthOffset,
    ...(row.scale === null ? {} : { scale: row.scale }),
    ...(row.anchorX === null ? {} : { anchorX: row.anchorX }),
    ...(row.anchorY === null ? {} : { anchorY: row.anchorY }),
  };
}

export function mapRoomFurnitureDbRowToRuntime(row: RoomFurnitureDbRow): RoomFurniture {
  return {
    id: row.id,
    catalogCode: row.catalogCode,
    x: row.x,
    y: row.y,
    rotation: row.rotation,
    ownerUserId: row.ownerUserId ?? 'system',
    state: mapRuntimeFurnitureState(row.state),
  };
}

export function mapInventoryDbRowsToRecords(rows: InventoryDbRow[]): InventoryItemRecord[] {
  return rows.map((row) => ({
    catalogCode: row.catalogCode,
    quantity: row.quantity,
  }));
}

export function deriveFloorMapDimensions(floorMap: string): { width: number; height: number } {
  const rows = floorMap.trim().split(/\r?\n/).filter((row) => row.length > 0);
  const width = rows.reduce((max, row) => Math.max(max, row.length), 0);

  if (rows.length === 0 || width === 0) {
    throw new Error('room floor_map is empty');
  }

  return {
    width,
    height: rows.length,
  };
}

function mapRuntimeFurnitureState(state: unknown): number {
  if (typeof state === 'number' && Number.isFinite(state)) {
    return state;
  }

  if (state && typeof state === 'object') {
    const record = state as Record<string, unknown>;
    for (const key of ['state', 'value', 'runtimeState']) {
      const value = record[key];
      if (typeof value === 'number' && Number.isFinite(value)) {
        return value;
      }
    }
  }

  return 0;
}

function sanitizeUsername(username: string, sessionId: string): string {
  return username.trim() || `Guest_${sessionId.slice(0, 6)}`;
}

function copyInventory(inventory: InventoryItemRecord[]): InventoryItemRecord[] {
  return inventory.map((item) => ({ ...item }));
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
