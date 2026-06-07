import { describe, expect, it } from 'vitest';
import { FURNITURE_CATALOG } from '@hotel-exchange/assets-metadata';
import type { FurnitureCatalog } from '@hotel-exchange/room-engine';
import { EXCHANGE_LOBBY_01 } from '../src/data/roomModels';
import { HotelRoomService } from '../src/rooms/HotelRoomService';
import {
  deriveFloorMapDimensions,
  loadRoomBootstrap,
  loadUserBootstrap,
  mapFurnitureCatalogDbRowsToCatalog,
  mapInventoryDbRowsToRecords,
  mapRoomDbRowToRoomModel,
  mapRoomFurnitureDbRowToRuntime,
  type RoomBootstrapRepositories,
  type UserBootstrapRepositories,
} from '../src/rooms/RoomPersistenceLoader';
import type { FurnitureCatalogDbRow } from '../src/db/repositories/furnitureCatalogRepository';
import type { InventoryDbRow } from '../src/db/repositories/inventoryRepository';
import type { RoomFurnitureDbRow } from '../src/db/repositories/roomFurnitureRepository';
import type { RoomDbRow } from '../src/db/repositories/roomRepository';
import type { UserDbRow } from '../src/db/repositories/userRepository';

const now = new Date('2026-01-01T00:00:00.000Z');

describe('RoomPersistenceLoader', () => {
  it('maps DB rows to runtime room, catalog, inventory, and room furniture records', () => {
    const room = mapRoomDbRowToRoomModel(makeRoomRow({ floorMap: '00x\n0b0' }));
    const catalog = mapFurnitureCatalogDbRowsToCatalog([
      makeCatalogRow({ code: 'desk', spriteKey: null, spritePath: null, scale: null }),
    ]);
    const furniture = mapRoomFurnitureDbRowToRuntime(
      makeRoomFurnitureRow({ ownerUserId: null, state: { runtimeState: 3 } }),
    );
    const inventory = mapInventoryDbRowsToRecords([
      makeInventoryRow({ catalogCode: 'desk', quantity: 2 }),
    ]);

    expect(room.width).toBe(3);
    expect(room.height).toBe(2);
    expect(room.wallMode).toBe('normal');
    expect(catalog.desk).toMatchObject({
      code: 'desk',
      spriteKey: 'desk',
      spritePath: '',
    });
    expect(catalog.desk.scale).toBeUndefined();
    expect(furniture.ownerUserId).toBe('system');
    expect(furniture.state).toBe(3);
    expect(inventory).toEqual([{ catalogCode: 'desk', quantity: 2 }]);
  });

  it('derives floor map dimensions from DB floor_map text', () => {
    expect(deriveFloorMapDimensions('0x\n000\n00')).toEqual({ width: 3, height: 3 });
  });

  it('loads room bootstrap from DB repositories', async () => {
    const repositories: RoomBootstrapRepositories = {
      findRoomByCode: async () => makeRoomRow({ id: 'db-room-1', code: 'exchange_lobby_01' }),
      listFurnitureCatalog: async () => makeCatalogRowsFromMemoryCatalog(FURNITURE_CATALOG),
      listRoomFurniture: async () => [
        makeRoomFurnitureRow({
          id: 'db-furniture-1',
          roomId: 'db-room-1',
          catalogCode: 'green_leather_sofa',
          ownerUserId: null,
          x: 3,
          y: 4,
          state: {},
        }),
      ],
    };

    const bootstrap = await loadRoomBootstrap({
      roomCode: 'exchange_lobby_01',
      databaseEnabled: true,
      repositories,
    });

    expect(bootstrap.source).toBe('db');
    expect(bootstrap.room.id).toBe('db-room-1');
    expect(bootstrap.catalog.green_leather_sofa).toBeDefined();
    expect(bootstrap.roomFurniture).toEqual([
      {
        id: 'db-furniture-1',
        catalogCode: 'green_leather_sofa',
        x: 3,
        y: 4,
        rotation: 0,
        ownerUserId: 'system',
        state: 0,
      },
    ]);
  });

  it('keeps DB room bootstrap but uses initial furniture when DB room_furniture is empty', async () => {
    const repositories: RoomBootstrapRepositories = {
      findRoomByCode: async () => makeRoomRow({ code: EXCHANGE_LOBBY_01.code, floorMap: EXCHANGE_LOBBY_01.floorMap }),
      listFurnitureCatalog: async () => makeCatalogRowsFromMemoryCatalog(FURNITURE_CATALOG),
      listRoomFurniture: async () => [],
    };

    const bootstrap = await loadRoomBootstrap({
      roomCode: EXCHANGE_LOBBY_01.code,
      databaseEnabled: true,
      repositories,
    });

    expect(bootstrap.source).toBe('db');
    expect(bootstrap.roomFurniture.map((item) => item.id)).toEqual([
      'initial-green-leather-sofa',
      'initial-dark-wood-coffee-table',
      'initial-red-executive-chair',
      'initial-table-silo-med',
    ]);
  });

  it('falls back to the memory room and catalog when DB catalog is empty', async () => {
    const repositories: RoomBootstrapRepositories = {
      findRoomByCode: async () => makeRoomRow({ code: EXCHANGE_LOBBY_01.code }),
      listFurnitureCatalog: async () => [],
      listRoomFurniture: async () => [],
    };

    const bootstrap = await loadRoomBootstrap({
      roomCode: EXCHANGE_LOBBY_01.code,
      databaseEnabled: true,
      repositories,
    });

    expect(bootstrap.source).toBe('memory');
    expect(bootstrap.reason).toBe('furniture_catalog is empty');
    expect(bootstrap.room.id).toBe(EXCHANGE_LOBBY_01.id);
    expect(bootstrap.catalog.green_leather_sofa).toBeDefined();
    expect(bootstrap.roomFurniture).toHaveLength(4);
  });

  it('falls back to memory room bootstrap when DB repositories fail', async () => {
    const repositories: RoomBootstrapRepositories = {
      findRoomByCode: async () => {
        throw new Error('database unavailable');
      },
      listFurnitureCatalog: async () => [],
      listRoomFurniture: async () => [],
    };

    const bootstrap = await loadRoomBootstrap({
      roomCode: EXCHANGE_LOBBY_01.code,
      databaseEnabled: true,
      repositories,
    });

    expect(bootstrap.source).toBe('memory');
    expect(bootstrap.reason).toBe('database unavailable');
    expect(bootstrap.room.code).toBe(EXCHANGE_LOBBY_01.code);
  });

  it('loads user bootstrap inventory from DB under the session id', async () => {
    const repositories: UserBootstrapRepositories = {
      findUserByUsername: async () => makeUserRow({ id: 'db-user-1', username: 'trader' }),
      createUserIfMissing: async () => makeUserRow({ id: 'created-user', username: 'trader' }),
      listInventoryByUserId: async (userId) => [
        makeInventoryRow({ userId, catalogCode: 'green_leather_sofa', quantity: 2 }),
      ],
    };

    const bootstrap = await loadUserBootstrap({
      sessionId: 'session-1',
      username: 'trader',
      fallbackInventory: fallbackInventory,
      databaseEnabled: true,
      repositories,
    });

    expect(bootstrap.source).toBe('db');
    expect(bootstrap.sessionId).toBe('session-1');
    expect(bootstrap.dbUserId).toBe('db-user-1');
    expect(bootstrap.inventory).toEqual([{ catalogCode: 'green_leather_sofa', quantity: 2 }]);
  });

  it('creates missing DB users before loading inventory', async () => {
    let createdUsername = '';
    const repositories: UserBootstrapRepositories = {
      findUserByUsername: async () => null,
      createUserIfMissing: async (username) => {
        createdUsername = username;
        return makeUserRow({ id: 'db-user-created', username });
      },
      listInventoryByUserId: async (userId) => [
        makeInventoryRow({ userId, catalogCode: 'table_silo_med', quantity: 1 }),
      ],
    };

    const bootstrap = await loadUserBootstrap({
      sessionId: 'session-2',
      username: 'broker',
      fallbackInventory: fallbackInventory,
      databaseEnabled: true,
      repositories,
    });

    expect(createdUsername).toBe('broker');
    expect(bootstrap.source).toBe('db');
    expect(bootstrap.dbUserId).toBe('db-user-created');
  });

  it('falls back to seeded memory inventory when DB inventory is empty', async () => {
    const repositories: UserBootstrapRepositories = {
      findUserByUsername: async () => makeUserRow({ id: 'db-user-1', username: 'trader' }),
      createUserIfMissing: async () => makeUserRow({ id: 'created-user', username: 'trader' }),
      listInventoryByUserId: async () => [],
    };

    const bootstrap = await loadUserBootstrap({
      sessionId: 'session-1',
      username: 'trader',
      fallbackInventory: fallbackInventory,
      databaseEnabled: true,
      repositories,
    });

    expect(bootstrap.source).toBe('memory');
    expect(bootstrap.reason).toBe('inventory is empty');
    expect(bootstrap.dbUserId).toBe('db-user-1');
    expect(bootstrap.inventory).toEqual([{ catalogCode: 'red_executive_chair', quantity: 1 }]);
  });

  it('falls back to seeded memory inventory when DB user bootstrap fails', async () => {
    const repositories: UserBootstrapRepositories = {
      findUserByUsername: async () => {
        throw new Error('connection refused');
      },
      createUserIfMissing: async () => makeUserRow({}),
      listInventoryByUserId: async () => [],
    };

    const bootstrap = await loadUserBootstrap({
      sessionId: 'session-1',
      username: 'trader',
      fallbackInventory: fallbackInventory,
      databaseEnabled: true,
      repositories,
    });

    expect(bootstrap.source).toBe('memory');
    expect(bootstrap.reason).toBe('connection refused');
    expect(bootstrap.inventory).toEqual([{ catalogCode: 'red_executive_chair', quantity: 1 }]);
  });

  it('keeps runtime ownership keyed by sessionId when a dbUserId is known', () => {
    const service = new HotelRoomService(EXCHANGE_LOBBY_01, FURNITURE_CATALOG);
    service.addUser(
      'session-1',
      'trader',
      [{ catalogCode: 'red_executive_chair', quantity: 1 }],
      'db-user-1',
    );

    const result = service.handlePlaceFurniture('session-1', {
      catalogCode: 'red_executive_chair',
      x: 1,
      y: 4,
      rotation: 0,
    });

    expect(service.getDbUserIdForSession('session-1')).toBe('db-user-1');
    expect(service.getInventoryForUser('session-1')?.userId).toBe('session-1');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.ownerUserId).toBe('session-1');
    }
  });
});

function fallbackInventory() {
  return [{ catalogCode: 'red_executive_chair', quantity: 1 }];
}

function makeRoomRow(overrides: Partial<RoomDbRow> = {}): RoomDbRow {
  return {
    id: 'room-1',
    code: 'exchange_lobby_01',
    name: 'Main Lobby',
    modelCode: 'exchange_lobby_01',
    floorMap: '00\n00',
    spawnX: 0,
    spawnY: 0,
    spawnDirection: 2,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeCatalogRow(overrides: Partial<FurnitureCatalogDbRow> = {}): FurnitureCatalogDbRow {
  return {
    id: 'catalog-1',
    code: 'red_executive_chair',
    name: 'Red Executive Chair',
    width: 1,
    height: 1,
    blocksMovement: true,
    canSit: true,
    canWalk: false,
    canStack: false,
    defaultDirection: 0,
    spriteKey: 'red_executive_chair',
    spritePath: '/sprites/red_executive_chair.png',
    renderOffsetX: 0,
    renderOffsetY: 0,
    depthOffset: 0,
    scale: 1,
    anchorX: 0.5,
    anchorY: 1,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeCatalogRowsFromMemoryCatalog(catalog: FurnitureCatalog): FurnitureCatalogDbRow[] {
  return Object.values(catalog).map((item, index) => makeCatalogRow({
    id: `catalog-${index}`,
    code: item.code,
    name: item.name,
    width: item.width,
    height: item.height,
    blocksMovement: item.blocksMovement,
    canSit: item.canSit,
    canWalk: item.canWalk,
    canStack: item.canStack,
    defaultDirection: item.defaultDirection,
    spriteKey: item.spriteKey,
    spritePath: item.spritePath,
    renderOffsetX: item.renderOffsetX,
    renderOffsetY: item.renderOffsetY,
    depthOffset: item.depthOffset,
    scale: item.scale ?? null,
    anchorX: item.anchorX ?? null,
    anchorY: item.anchorY ?? null,
  }));
}

function makeRoomFurnitureRow(overrides: Partial<RoomFurnitureDbRow> = {}): RoomFurnitureDbRow {
  return {
    id: 'furniture-1',
    roomId: 'room-1',
    catalogCode: 'red_executive_chair',
    ownerUserId: 'db-user-1',
    x: 0,
    y: 0,
    rotation: 0,
    state: {},
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeInventoryRow(overrides: Partial<InventoryDbRow> = {}): InventoryDbRow {
  return {
    id: 'inventory-1',
    userId: 'db-user-1',
    catalogCode: 'red_executive_chair',
    quantity: 1,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeUserRow(overrides: Partial<UserDbRow> = {}): UserDbRow {
  return {
    id: 'db-user-1',
    username: 'trader',
    displayName: 'trader',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}
