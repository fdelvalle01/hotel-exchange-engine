import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type {
  FurnitureCatalog,
  FurnitureCatalogItem,
  RoomFurniture,
  RoomModel,
} from '@hotel-exchange/room-engine';
import { getFurnitureFootprint, getTileKey } from '@hotel-exchange/room-engine';
import { FURNITURE_CATALOG } from '@hotel-exchange/assets-metadata';
import { createInitialFurniture } from '../src/data/initialRoomFurniture';
import { EXCHANGE_LOBBY_01 } from '../src/data/roomModels';
import { HotelRoom } from '../src/rooms/HotelRoom';
import { HotelRoomState } from '../src/rooms/HotelRoomState';
import { HotelRoomService } from '../src/rooms/HotelRoomService';

const ORIGINAL_DATABASE_URL = process.env.DATABASE_URL;

beforeAll(() => {
  delete process.env.DATABASE_URL;
});

afterAll(() => {
  if (ORIGINAL_DATABASE_URL) {
    process.env.DATABASE_URL = ORIGINAL_DATABASE_URL;
    return;
  }

  delete process.env.DATABASE_URL;
});

// Simple 5x5 room: row 1 has b at (1,1) and x at (3,1)
const TEST_ROOM: RoomModel = {
  id: 'test',
  code: 'test_room',
  name: 'Test Room',
  width: 5,
  height: 5,
  floorMap: '00000\n0b0x0\n00000\n00000\n00000',
  spawnX: 0,
  spawnY: 0,
  spawnDirection: 2,
  wallMode: 'normal',
};

const BLOCKING_ITEM: FurnitureCatalogItem = {
  code: 'blocker',
  name: 'Blocker',
  width: 1,
  height: 1,
  blocksMovement: true,
  canSit: false,
  canWalk: false,
  canStack: false,
  defaultDirection: 0,
  spriteKey: 'blocker',
  spritePath: '',
  renderOffsetX: 0,
  renderOffsetY: 0,
  depthOffset: 0,
};

describe('HotelRoomService', () => {
  let service: HotelRoomService;

  beforeEach(() => {
    service = new HotelRoomService(TEST_ROOM, {});
  });

  // --- Test 1: instantiation ---
  it('can be instantiated with no users', () => {
    expect(service).toBeDefined();
    expect(service.getUserCount()).toBe(0);
  });

  // --- Test 2: user join ---
  it('addUser makes user appear in state', () => {
    service.addUser('session1', 'trader');
    expect(service.getUser('session1')).toBeDefined();
    expect(service.getUserCount()).toBe(1);
    expect(service.getUser('session1')?.username).toBe('trader');
  });

  // --- Test 3: spawn position ---
  it('user spawns at room spawnX / spawnY / spawnDirection', () => {
    const user = service.addUser('s1', 'broker');
    expect(user.x).toBe(TEST_ROOM.spawnX);
    expect(user.y).toBe(TEST_ROOM.spawnY);
    expect(user.direction).toBe(TEST_ROOM.spawnDirection);
  });

  // --- Test 4: valid MOVE_TO ---
  it('MOVE_TO to a valid tile updates position', () => {
    service.addUser('s1', 'trader');
    const result = service.handleMoveTo('s1', { x: 2, y: 0 });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.x).toBe(2);
      expect(result.data.y).toBe(0);
    }
    // persisted in service
    expect(service.getUser('s1')?.x).toBe(2);
    expect(service.getUser('s1')?.y).toBe(0);
  });

  // --- Test 5: MOVE_TO to x tile ---
  it('MOVE_TO to non-existent tile (x) is rejected', () => {
    service.addUser('s1', 'trader');
    const result = service.handleMoveTo('s1', { x: 3, y: 1 }); // 'x' in row 1
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('INVALID_MOVE');
    // position unchanged
    expect(service.getUser('s1')?.x).toBe(0);
    expect(service.getUser('s1')?.y).toBe(0);
  });

  // --- Test 6: MOVE_TO to b tile ---
  it('MOVE_TO to blocked tile (b) is rejected', () => {
    service.addUser('s1', 'trader');
    const result = service.handleMoveTo('s1', { x: 1, y: 1 }); // 'b' in row 1
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('INVALID_MOVE');
  });

  // --- Test 7: MOVE_TO to furniture blocker ---
  it('MOVE_TO to tile with blocksMovement furniture is rejected', () => {
    const catalog: FurnitureCatalog = { blocker: BLOCKING_ITEM };
    const furn: RoomFurniture = {
      id: 'f1',
      catalogCode: 'blocker',
      x: 2,
      y: 0,
      rotation: 0,
      ownerUserId: 'system',
      state: 0,
    };
    const svc = new HotelRoomService(TEST_ROOM, catalog, [furn]);
    svc.addUser('s1', 'trader');

    const result = svc.handleMoveTo('s1', { x: 2, y: 0 });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('INVALID_MOVE');
  });

  // --- Test 8: valid SEND_CHAT ---
  it('SEND_CHAT with valid message adds it to chat', () => {
    service.addUser('s1', 'trader');
    const result = service.handleSendChat('s1', { message: 'Buying BTC at 50k!' });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.message).toBe('Buying BTC at 50k!');
      expect(result.data.username).toBe('trader');
    }
    expect(service.getChatMessages()).toHaveLength(1);
  });

  // --- Test 9: SEND_CHAT empty ---
  it('SEND_CHAT with empty / whitespace message is rejected', () => {
    service.addUser('s1', 'trader');
    const blank = service.handleSendChat('s1', { message: '   ' });
    expect(blank.ok).toBe(false);
    if (!blank.ok) expect(blank.code).toBe('INVALID_CHAT');

    const empty = service.handleSendChat('s1', { message: '' });
    expect(empty.ok).toBe(false);
    expect(service.getChatMessages()).toHaveLength(0);
  });

  // --- Test 10: onLeave removes user ---
  it('removeUser removes user from state', () => {
    service.addUser('s1', 'trader');
    service.addUser('s2', 'broker');
    expect(service.getUserCount()).toBe(2);

    service.removeUser('s1');
    expect(service.getUserCount()).toBe(1);
    expect(service.getUser('s1')).toBeUndefined();
    expect(service.getUser('s2')).toBeDefined();
  });

  // --- Bonus tests ---

  it('SEND_CHAT message over 140 chars is rejected', () => {
    service.addUser('s1', 'trader');
    const result = service.handleSendChat('s1', { message: 'x'.repeat(141) });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('INVALID_CHAT');
  });

  it('SEND_CHAT trims surrounding whitespace', () => {
    service.addUser('s1', 'trader');
    const result = service.handleSendChat('s1', { message: '  hello  ' });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.message).toBe('hello');
  });

  it('MOVE_TO for unknown user returns NOT_JOINED', () => {
    const result = service.handleMoveTo('ghost', { x: 1, y: 0 });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('NOT_JOINED');
  });

  it('SEND_CHAT for unknown user returns NOT_JOINED', () => {
    const result = service.handleSendChat('ghost', { message: 'hello' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('NOT_JOINED');
  });

  it('multiple users can move independently', () => {
    service.addUser('s1', 'trader');
    service.addUser('s2', 'broker');
    service.handleMoveTo('s1', { x: 1, y: 0 });
    service.handleMoveTo('s2', { x: 2, y: 0 });
    expect(service.getUser('s1')?.x).toBe(1);
    expect(service.getUser('s2')?.x).toBe(2);
  });

  it('chat history is capped at 50 messages', () => {
    service.addUser('s1', 'trader');
    for (let i = 0; i < 55; i++) {
      service.handleSendChat('s1', { message: `Message ${i}` });
    }
    expect(service.getChatMessages()).toHaveLength(50);
    // last message should be the most recent
    const last = service.getChatMessages()[49];
    expect(last.message).toBe('Message 54');
  });

  it('production room spawn is on a valid walkable tile (lobby)', () => {
    const prodService = new HotelRoomService(EXCHANGE_LOBBY_01, {});
    const user = prodService.addUser('s1', 'trader');
    expect(user.x).toBe(EXCHANGE_LOBBY_01.spawnX);
    expect(user.y).toBe(EXCHANGE_LOBBY_01.spawnY);
    // moving from spawn to adjacent walkable tile should succeed
    const result = prodService.handleMoveTo('s1', { x: user.x + 1, y: user.y });
    expect(result.ok).toBe(true);
  });

  it('username is sanitized if blank', () => {
    const user = service.addUser('s1', '   ');
    expect(user.username).not.toBe('');
    expect(user.username.length).toBeGreaterThan(0);
  });

  it('trader receives the expected inventory seed', () => {
    const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
    svc.addUser('s1', 'trader');

    expect(svc.getInventoryForUser('s1')?.items).toEqual([
      { catalogCode: 'green_leather_sofa', quantity: 1 },
      { catalogCode: 'dark_wood_coffee_table', quantity: 1 },
      { catalogCode: 'red_executive_chair', quantity: 1 },
      { catalogCode: 'table_silo_med', quantity: 1 },
    ]);
  });

  it('broker receives the expected inventory seed', () => {
    const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
    svc.addUser('s1', 'broker');

    expect(svc.getInventoryForUser('s1')?.items).toEqual([
      { catalogCode: 'dark_wood_coffee_table', quantity: 1 },
      { catalogCode: 'red_executive_chair', quantity: 1 },
      { catalogCode: 'table_silo_med', quantity: 1 },
    ]);
  });

  it('guest receives the default inventory seed', () => {
    const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
    svc.addUser('s1', 'guest');

    expect(svc.getInventoryForUser('s1')?.items).toEqual([
      { catalogCode: 'table_silo_med', quantity: 1 },
      { catalogCode: 'red_executive_chair', quantity: 1 },
    ]);
  });

  it('inventory seed only contains catalog codes that exist', () => {
    const catalog: FurnitureCatalog = {
      red_executive_chair: FURNITURE_CATALOG.red_executive_chair,
    };
    const svc = new HotelRoomService(TEST_ROOM, catalog);
    svc.addUser('s1', 'guest');

    expect(svc.getInventoryForUser('s1')?.items).toEqual([
      { catalogCode: 'red_executive_chair', quantity: 1 },
    ]);
  });

  it('initial lobby furniture is created from the catalog', () => {
    const initialFurniture = createInitialFurniture(EXCHANGE_LOBBY_01, FURNITURE_CATALOG);

    expect(initialFurniture).toHaveLength(4);
    expect(initialFurniture.map((f) => f.catalogCode)).toEqual([
      'green_leather_sofa',
      'dark_wood_coffee_table',
      'red_executive_chair',
      'table_silo_med',
    ]);
  });

  it('initial lobby furniture does not overlap', () => {
    const initialFurniture = createInitialFurniture(EXCHANGE_LOBBY_01, FURNITURE_CATALOG);
    const occupied = new Set<string>();

    for (const furniture of initialFurniture) {
      const catalogItem = FURNITURE_CATALOG[furniture.catalogCode];
      expect(catalogItem).toBeDefined();

      for (const tile of getFurnitureFootprint(furniture, catalogItem)) {
        const key = getTileKey(tile.x, tile.y);
        expect(occupied.has(key)).toBe(false);
        occupied.add(key);
      }
    }
  });

  it('production room rejects movement onto initial blocking furniture', () => {
    const initialFurniture = createInitialFurniture(EXCHANGE_LOBBY_01, FURNITURE_CATALOG);
    const prodService = new HotelRoomService(EXCHANGE_LOBBY_01, FURNITURE_CATALOG, initialFurniture);
    prodService.addUser('s1', 'trader');

    const result = prodService.handleMoveTo('s1', { x: 3, y: 4 });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('INVALID_MOVE');
      expect(result.message).toContain('blocked by furniture');
    }
  });

  it('production room allows movement to a free tile with initial furniture present', () => {
    const initialFurniture = createInitialFurniture(EXCHANGE_LOBBY_01, FURNITURE_CATALOG);
    const prodService = new HotelRoomService(EXCHANGE_LOBBY_01, FURNITURE_CATALOG, initialFurniture);
    prodService.addUser('s1', 'trader');

    const result = prodService.handleMoveTo('s1', { x: 6, y: 5 });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.x).toBe(6);
      expect(result.data.y).toBe(5);
    }
  });

  it('HotelRoom starts with initial furniture in Colyseus state', () => {
    const room = new HotelRoom();
    room.onCreate();

    expect(room.state.furniture.size).toBe(4);
    expect(room.state.furniture.get('initial-green-leather-sofa')?.catalogCode).toBe(
      'green_leather_sofa',
    );
    expect(room.state.furniture.get('initial-table-silo-med')?.catalogCode).toBe(
      'table_silo_med',
    );
  });

  it('HotelRoom publishes user inventory in Colyseus state', () => {
    const room = new HotelRoom();
    room.onCreate();
    room.onJoin({ sessionId: 'session1' } as any, { username: 'trader' });

    const inventory = room.state.inventories.get('session1');

    expect(inventory?.userId).toBe('session1');
    expect(inventory?.items.size).toBe(4);
    expect(inventory?.items.get('green_leather_sofa')?.quantity).toBe(1);
    expect(inventory?.items.get('table_silo_med')?.quantity).toBe(1);
  });

  it('HotelRoom removes user inventory from state on leave', () => {
    const room = new HotelRoom();
    room.onCreate();
    const client = { sessionId: 'session1' } as any;
    room.onJoin(client, { username: 'trader' });

    room.onLeave(client);

    expect(room.state.users.has('session1')).toBe(false);
    expect(room.state.inventories.has('session1')).toBe(false);
  });

  it('HotelRoom schema serializes users and initial furniture for clients', () => {
    const room = new HotelRoom();
    room.onCreate();
    room.onJoin({ sessionId: 'session1' } as any, { username: 'trader' });

    const decoded = new HotelRoomState();
    decoded.decode(room.state.encodeAll());

    expect(decoded.roomId).toBe(EXCHANGE_LOBBY_01.id);
    expect(decoded.users.size).toBe(1);
    expect(decoded.users.get('session1')?.username).toBe('trader');
    expect(decoded.furniture.size).toBe(4);
    expect(decoded.furniture.get('initial-green-leather-sofa')?.catalogCode).toBe(
      'green_leather_sofa',
    );
    expect(decoded.furniture.get('initial-table-silo-med')?.catalogCode).toBe(
      'table_silo_med',
    );
  });

  it('HotelRoom schema serializes inventory for clients', () => {
    const room = new HotelRoom();
    room.onCreate();
    room.onJoin({ sessionId: 'session1' } as any, { username: 'broker' });

    const decoded = new HotelRoomState();
    decoded.decode(room.state.encodeAll());

    const inventory = decoded.inventories.get('session1');
    expect(inventory?.userId).toBe('session1');
    expect(inventory?.items.size).toBe(3);
    expect(inventory?.items.get('dark_wood_coffee_table')?.quantity).toBe(1);
    expect(inventory?.items.get('table_silo_med')?.quantity).toBe(1);
  });

  // ─── FASE 8B: handlePlaceFurniture ───────────────────────────────────────────

  describe('handlePlaceFurniture', () => {
    it('places furniture successfully and returns it in getFurnitureList', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');

      const result = svc.handlePlaceFurniture('s1', {
        catalogCode: 'red_executive_chair',
        x: 1,
        y: 0,
        rotation: 0,
      });

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.catalogCode).toBe('red_executive_chair');
        expect(result.data.x).toBe(1);
        expect(result.data.y).toBe(0);
        expect(result.data.ownerUserId).toBe('s1');
      }

      const list = svc.getFurnitureList();
      expect(list.some((f) => f.catalogCode === 'red_executive_chair' && f.x === 1 && f.y === 0)).toBe(true);
    });

    it('generated furniture ID has format placed-N', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');

      const result = svc.handlePlaceFurniture('s1', {
        catalogCode: 'red_executive_chair',
        x: 1,
        y: 0,
        rotation: 0,
      });

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.id).toMatch(/^placed-\d+$/);
      }
    });

    it('each placement increments the sequence', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');

      // Use two different catalog items (each with quantity=1 in trader seed)
      const r1 = svc.handlePlaceFurniture('s1', { catalogCode: 'red_executive_chair', x: 1, y: 0, rotation: 0 });
      // table_silo_med is 2x2; place at (0,2) → footprint (0,2),(1,2),(0,3),(1,3) — all walkable in TEST_ROOM
      const r2 = svc.handlePlaceFurniture('s1', { catalogCode: 'table_silo_med', x: 0, y: 2, rotation: 0 });

      expect(r1.ok).toBe(true);
      expect(r2.ok).toBe(true);
      if (r1.ok && r2.ok) {
        expect(r1.data.id).not.toBe(r2.data.id);
        const n1 = parseInt(r1.data.id.split('-')[1]);
        const n2 = parseInt(r2.data.id.split('-')[1]);
        expect(n2).toBe(n1 + 1);
      }
    });

    it('decrements inventory quantity after placement', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');

      svc.handlePlaceFurniture('s1', { catalogCode: 'red_executive_chair', x: 1, y: 0, rotation: 0 });

      const inv = svc.getInventoryForUser('s1');
      const item = inv?.items.find((i) => i.catalogCode === 'red_executive_chair');
      expect(item?.quantity).toBe(0);
    });

    it('keeps item in inventory at quantity 0 after decrement', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');

      svc.handlePlaceFurniture('s1', { catalogCode: 'red_executive_chair', x: 1, y: 0, rotation: 0 });

      const inv = svc.getInventoryForUser('s1');
      expect(inv?.items.some((i) => i.catalogCode === 'red_executive_chair')).toBe(true);
    });

    it('returns NOT_JOINED if user is not in the room', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);

      const result = svc.handlePlaceFurniture('ghost', {
        catalogCode: 'red_executive_chair',
        x: 1,
        y: 0,
        rotation: 0,
      });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe('NOT_JOINED');
    });

    it('returns INVALID_CATALOG for unknown catalogCode', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');

      const result = svc.handlePlaceFurniture('s1', {
        catalogCode: 'totally_fake_item',
        x: 1,
        y: 0,
        rotation: 0,
      });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe('INVALID_CATALOG');
    });

    it('returns NOT_IN_INVENTORY if user does not have the item', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'guest'); // guest gets table_silo_med + red_executive_chair

      const result = svc.handlePlaceFurniture('s1', {
        catalogCode: 'green_leather_sofa', // not in guest seed
        x: 1,
        y: 0,
        rotation: 0,
      });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe('NOT_IN_INVENTORY');
    });

    it('returns INSUFFICIENT_QUANTITY when item quantity is 0', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');

      // Place the only chair
      svc.handlePlaceFurniture('s1', { catalogCode: 'red_executive_chair', x: 1, y: 0, rotation: 0 });

      // Try to place again — quantity is now 0
      const result = svc.handlePlaceFurniture('s1', {
        catalogCode: 'red_executive_chair',
        x: 2,
        y: 0,
        rotation: 0,
      });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe('INSUFFICIENT_QUANTITY');
    });

    it('returns INVALID_PLACEMENT when tile is occupied by existing furniture', () => {
      const catalog: FurnitureCatalog = { blocker: BLOCKING_ITEM };
      const occupiedFurniture: RoomFurniture = {
        id: 'f1',
        catalogCode: 'blocker',
        x: 1,
        y: 0,
        rotation: 0,
        ownerUserId: 'system',
        state: 0,
      };
      const inventoryCatalog: FurnitureCatalog = {
        ...catalog,
        red_executive_chair: FURNITURE_CATALOG.red_executive_chair,
      };
      const svc = new HotelRoomService(TEST_ROOM, inventoryCatalog, [occupiedFurniture]);
      svc.addUser('s1', 'trader');

      const result = svc.handlePlaceFurniture('s1', {
        catalogCode: 'red_executive_chair',
        x: 1,
        y: 0,
        rotation: 0,
      });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe('INVALID_PLACEMENT');
    });

    it('returns INVALID_PLACEMENT when tile does not exist in floorMap', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');

      const result = svc.handlePlaceFurniture('s1', {
        catalogCode: 'red_executive_chair',
        x: 99,
        y: 99,
        rotation: 0,
      });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe('INVALID_PLACEMENT');
    });

    it('does not modify state when placement fails', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');
      const initialCount = svc.getFurnitureList().length;

      svc.handlePlaceFurniture('s1', { catalogCode: 'red_executive_chair', x: 99, y: 99, rotation: 0 });

      expect(svc.getFurnitureList().length).toBe(initialCount);
      const inv = svc.getInventoryForUser('s1');
      expect(inv?.items.find((i) => i.catalogCode === 'red_executive_chair')?.quantity).toBe(1);
    });

    it('placed furniture blocks subsequent MOVE_TO on that tile', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');

      svc.handlePlaceFurniture('s1', { catalogCode: 'red_executive_chair', x: 2, y: 0, rotation: 0 });

      const moveResult = svc.handleMoveTo('s1', { x: 2, y: 0 });
      expect(moveResult.ok).toBe(false);
      if (!moveResult.ok) expect(moveResult.code).toBe('INVALID_MOVE');
    });
  });

  // ─── FASE 8B: HotelRoom Colyseus state sync ───────────────────────────────

  describe('HotelRoom PLACE_FURNITURE Colyseus integration', () => {
    it('PLACE_FURNITURE adds furniture to Colyseus state', () => {
      const room = new HotelRoom();
      room.onCreate();
      room.onJoin({ sessionId: 'session1' } as any, { username: 'trader' });

      const client = { sessionId: 'session1', send: () => {} } as any;
      // (1,4) is a free walkable tile in EXCHANGE_LOBBY_01 (row 4 = 000000000000)
      (room as any).handlePlaceFurniture(client, {
        catalogCode: 'red_executive_chair',
        x: 1,
        y: 4,
        rotation: 0,
      });

      const added = [...room.state.furniture.values()].find(
        (f) => f.catalogCode === 'red_executive_chair' && f.x === 1 && f.y === 4,
      );
      expect(added).toBeDefined();
      expect(added?.id).toMatch(/^placed-\d+$/);
    });

    it('PLACE_FURNITURE decrements inventory in Colyseus state', () => {
      const room = new HotelRoom();
      room.onCreate();
      room.onJoin({ sessionId: 'session1' } as any, { username: 'trader' });

      const client = { sessionId: 'session1', send: () => {} } as any;
      (room as any).handlePlaceFurniture(client, {
        catalogCode: 'red_executive_chair',
        x: 1,
        y: 4,
        rotation: 0,
      });

      const inv = room.state.inventories.get('session1');
      expect(inv?.items.get('red_executive_chair')?.quantity).toBe(0);
    });

    it('PLACE_FURNITURE invalid payload sends error to client', () => {
      const room = new HotelRoom();
      room.onCreate();
      room.onJoin({ sessionId: 'session1' } as any, { username: 'trader' });

      const errors: { code: string; message: string }[] = [];
      const client = {
        sessionId: 'session1',
        send: (_evt: string, data: any) => { errors.push(data); },
      } as any;

      // Missing x, y, rotation
      (room as any).handlePlaceFurniture(client, { catalogCode: 'red_executive_chair' });

      expect(errors.length).toBeGreaterThan(0);
    });

    it('PLACE_FURNITURE placement state is serializable for clients', () => {
      const room = new HotelRoom();
      room.onCreate();
      room.onJoin({ sessionId: 'session1' } as any, { username: 'trader' });

      const client = { sessionId: 'session1', send: () => {} } as any;
      (room as any).handlePlaceFurniture(client, {
        catalogCode: 'red_executive_chair',
        x: 1,
        y: 4,
        rotation: 0,
      });

      const decoded = new HotelRoomState();
      decoded.decode(room.state.encodeAll());

      const added = [...decoded.furniture.values()].find(
        (f) => f.catalogCode === 'red_executive_chair' && f.x === 1 && f.y === 4,
      );
      expect(added).toBeDefined();
      expect(decoded.inventories.get('session1')?.items.get('red_executive_chair')?.quantity).toBe(0);
    });
  });

  // ─── FASE 8C: handlePickupFurniture ───────────────────────────────────────

  describe('handlePickupFurniture', () => {
    it('picks up own placed furniture successfully', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');
      const place = svc.handlePlaceFurniture('s1', { catalogCode: 'red_executive_chair', x: 1, y: 0, rotation: 0 });
      expect(place.ok).toBe(true);
      if (!place.ok) return;

      const result = svc.handlePickupFurniture('s1', { furnitureId: place.data.id });

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.catalogCode).toBe('red_executive_chair');
        expect(result.data.id).toBe(place.data.id);
      }
    });

    it('removes furniture from getFurnitureList after pickup', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');
      const place = svc.handlePlaceFurniture('s1', { catalogCode: 'red_executive_chair', x: 1, y: 0, rotation: 0 });
      expect(place.ok).toBe(true);
      if (!place.ok) return;

      svc.handlePickupFurniture('s1', { furnitureId: place.data.id });

      const list = svc.getFurnitureList();
      expect(list.some((f) => f.id === place.data.id)).toBe(false);
    });

    it('increments inventory quantity after pickup', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');
      // Place first (quantity goes to 0)
      const place = svc.handlePlaceFurniture('s1', { catalogCode: 'red_executive_chair', x: 1, y: 0, rotation: 0 });
      expect(place.ok).toBe(true);
      if (!place.ok) return;
      expect(svc.getInventoryForUser('s1')?.items.find(i => i.catalogCode === 'red_executive_chair')?.quantity).toBe(0);

      svc.handlePickupFurniture('s1', { furnitureId: place.data.id });

      expect(svc.getInventoryForUser('s1')?.items.find(i => i.catalogCode === 'red_executive_chair')?.quantity).toBe(1);
    });

    it('creates inventory item if catalogCode was not present', () => {
      // Build a service where a user does NOT have an item in their seed,
      // but a placed furniture with that catalogCode exists.
      const catalog: FurnitureCatalog = {
        green_leather_sofa: FURNITURE_CATALOG.green_leather_sofa!,
        red_executive_chair: FURNITURE_CATALOG.red_executive_chair!,
      };
      const chairPlaced: RoomFurniture = {
        id: 'placed-external',
        catalogCode: 'green_leather_sofa',
        x: 1,
        y: 0,
        rotation: 0,
        ownerUserId: 's1',
        state: 0,
      };
      const svc = new HotelRoomService(TEST_ROOM, catalog, [chairPlaced]);
      svc.addUser('s1', 'guest'); // guest only gets table_silo_med + red_executive_chair (filtered by catalog)

      const result = svc.handlePickupFurniture('s1', { furnitureId: 'placed-external' });

      expect(result.ok).toBe(true);
      const inv = svc.getInventoryForUser('s1');
      const item = inv?.items.find(i => i.catalogCode === 'green_leather_sofa');
      expect(item).toBeDefined();
      expect(item?.quantity).toBe(1);
    });

    it('returns FURNITURE_NOT_FOUND for unknown furniture id', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');

      const result = svc.handlePickupFurniture('s1', { furnitureId: 'nonexistent-id' });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe('FURNITURE_NOT_FOUND');
    });

    it('returns SYSTEM_FURNITURE for initial system furniture', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG, [
        {
          id: 'initial-sofa',
          catalogCode: 'red_executive_chair',
          x: 1,
          y: 0,
          rotation: 0,
          ownerUserId: 'system',
          state: 0,
        },
      ]);
      svc.addUser('s1', 'trader');

      const result = svc.handlePickupFurniture('s1', { furnitureId: 'initial-sofa' });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe('SYSTEM_FURNITURE');
    });

    it('returns NOT_OWNER when furniture belongs to another user', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG, [
        {
          id: 'others-chair',
          catalogCode: 'red_executive_chair',
          x: 1,
          y: 0,
          rotation: 0,
          ownerUserId: 's2',
          state: 0,
        },
      ]);
      svc.addUser('s1', 'trader');

      const result = svc.handlePickupFurniture('s1', { furnitureId: 'others-chair' });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe('NOT_OWNER');
    });

    it('returns INVALID_PAYLOAD for empty furnitureId', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');

      const result = svc.handlePickupFurniture('s1', { furnitureId: '' });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe('INVALID_PAYLOAD');
    });

    it('returns NOT_JOINED for unknown user', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);

      const result = svc.handlePickupFurniture('ghost', { furnitureId: 'any-id' });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe('NOT_JOINED');
    });

    it('furniture is NOT removed when pickup fails (NOT_FOUND)', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');
      const place = svc.handlePlaceFurniture('s1', { catalogCode: 'red_executive_chair', x: 1, y: 0, rotation: 0 });
      expect(place.ok).toBe(true);
      if (!place.ok) return;
      const countBefore = svc.getFurnitureList().length;

      svc.handlePickupFurniture('s1', { furnitureId: 'wrong-id' });

      expect(svc.getFurnitureList().length).toBe(countBefore);
    });

    it('inventory is NOT changed when pickup fails (NOT_OWNER)', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG, [
        {
          id: 'others-chair',
          catalogCode: 'red_executive_chair',
          x: 2,
          y: 0,
          rotation: 0,
          ownerUserId: 's2',
          state: 0,
        },
      ]);
      svc.addUser('s1', 'trader');
      const quantityBefore = svc.getInventoryForUser('s1')?.items.find(i => i.catalogCode === 'red_executive_chair')?.quantity ?? -1;

      svc.handlePickupFurniture('s1', { furnitureId: 'others-chair' });

      expect(svc.getInventoryForUser('s1')?.items.find(i => i.catalogCode === 'red_executive_chair')?.quantity).toBe(quantityBefore);
    });

    it('tile becomes walkable after pickup (MOVE_TO succeeds)', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');

      const place = svc.handlePlaceFurniture('s1', { catalogCode: 'red_executive_chair', x: 2, y: 0, rotation: 0 });
      expect(place.ok).toBe(true);
      if (!place.ok) return;
      expect(svc.handleMoveTo('s1', { x: 2, y: 0 }).ok).toBe(false); // blocked

      svc.handlePickupFurniture('s1', { furnitureId: place.data.id });

      expect(svc.handleMoveTo('s1', { x: 2, y: 0 }).ok).toBe(true); // now free
    });
  });

  // ─── FASE 8E: handleMoveFurniture ────────────────────────────────────────

  describe('handleMoveFurniture', () => {
    it('moves own furniture to a new position successfully', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');
      const place = svc.handlePlaceFurniture('s1', { catalogCode: 'red_executive_chair', x: 0, y: 0, rotation: 0 });
      expect(place.ok).toBe(true);
      if (!place.ok) return;

      const result = svc.handleMoveFurniture('s1', { furnitureId: place.data.id, x: 2, y: 0 });

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.x).toBe(2);
        expect(result.data.y).toBe(0);
        expect(result.data.id).toBe(place.data.id);
      }
    });

    it('updates x/y in getFurnitureList after move', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');
      const place = svc.handlePlaceFurniture('s1', { catalogCode: 'red_executive_chair', x: 0, y: 0, rotation: 0 });
      expect(place.ok).toBe(true);
      if (!place.ok) return;

      svc.handleMoveFurniture('s1', { furnitureId: place.data.id, x: 4, y: 3 });

      const f = svc.getFurnitureList().find((f) => f.id === place.data.id);
      expect(f?.x).toBe(4);
      expect(f?.y).toBe(3);
    });

    it('does NOT change inventory quantity after move', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');
      const place = svc.handlePlaceFurniture('s1', { catalogCode: 'red_executive_chair', x: 0, y: 0, rotation: 0 });
      expect(place.ok).toBe(true);
      if (!place.ok) return;
      const qtyBefore = svc.getInventoryForUser('s1')?.items.find(i => i.catalogCode === 'red_executive_chair')?.quantity;

      svc.handleMoveFurniture('s1', { furnitureId: place.data.id, x: 2, y: 0 });

      const qtyAfter = svc.getInventoryForUser('s1')?.items.find(i => i.catalogCode === 'red_executive_chair')?.quantity;
      expect(qtyAfter).toBe(qtyBefore); // no change
    });

    it('returns NOT_JOINED for unknown user', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);

      const result = svc.handleMoveFurniture('ghost', { furnitureId: 'any', x: 1, y: 0 });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe('NOT_JOINED');
    });

    it('returns INVALID_PAYLOAD for empty furnitureId', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');

      const result = svc.handleMoveFurniture('s1', { furnitureId: '', x: 1, y: 0 });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe('INVALID_PAYLOAD');
    });

    it('returns INVALID_PAYLOAD when x or y are not numbers', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');

      const result = svc.handleMoveFurniture('s1', {
        furnitureId: 'any',
        x: 'one' as unknown as number,
        y: 0,
      });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe('INVALID_PAYLOAD');
    });

    it('returns FURNITURE_NOT_FOUND for unknown furniture id', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');

      const result = svc.handleMoveFurniture('s1', { furnitureId: 'nonexistent-id', x: 1, y: 0 });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe('FURNITURE_NOT_FOUND');
    });

    it('returns SYSTEM_FURNITURE for initial system furniture', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG, [
        { id: 'initial-sofa', catalogCode: 'red_executive_chair', x: 1, y: 0, rotation: 0, ownerUserId: 'system', state: 0 },
      ]);
      svc.addUser('s1', 'trader');

      const result = svc.handleMoveFurniture('s1', { furnitureId: 'initial-sofa', x: 2, y: 0 });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe('SYSTEM_FURNITURE');
    });

    it('returns NOT_OWNER when furniture belongs to another user', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG, [
        { id: 'others-chair', catalogCode: 'red_executive_chair', x: 2, y: 0, rotation: 0, ownerUserId: 's2', state: 0 },
      ]);
      svc.addUser('s1', 'trader');

      const result = svc.handleMoveFurniture('s1', { furnitureId: 'others-chair', x: 3, y: 0 });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe('NOT_OWNER');
    });

    it('returns INVALID_ROTATION when optional rotation argument is invalid', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');
      const place = svc.handlePlaceFurniture('s1', { catalogCode: 'red_executive_chair', x: 0, y: 0, rotation: 0 });
      expect(place.ok).toBe(true);
      if (!place.ok) return;

      const result = svc.handleMoveFurniture('s1', { furnitureId: place.data.id, x: 1, y: 0, rotation: 3 });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe('INVALID_ROTATION');
    });

    it('returns INVALID_PLACEMENT when destination is outside the floorMap', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');
      const place = svc.handlePlaceFurniture('s1', { catalogCode: 'red_executive_chair', x: 0, y: 0, rotation: 0 });
      expect(place.ok).toBe(true);
      if (!place.ok) return;

      const result = svc.handleMoveFurniture('s1', { furnitureId: place.data.id, x: 99, y: 99 });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe('INVALID_PLACEMENT');
    });

    it('returns INVALID_PLACEMENT when destination collides with another furniture', () => {
      // chair at (0,0), coffee table at (2,2); move chair to (2,2) → collision
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');
      const placeChair = svc.handlePlaceFurniture('s1', { catalogCode: 'red_executive_chair', x: 0, y: 0, rotation: 0 });
      expect(placeChair.ok).toBe(true);
      if (!placeChair.ok) return;
      const placeTable = svc.handlePlaceFurniture('s1', { catalogCode: 'dark_wood_coffee_table', x: 2, y: 2, rotation: 0 });
      expect(placeTable.ok).toBe(true);
      if (!placeTable.ok) return;

      const result = svc.handleMoveFurniture('s1', { furnitureId: placeChair.data.id, x: 2, y: 2 });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe('INVALID_PLACEMENT');
    });

    it('x/y are NOT changed when move fails', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');
      const place = svc.handlePlaceFurniture('s1', { catalogCode: 'red_executive_chair', x: 0, y: 0, rotation: 0 });
      expect(place.ok).toBe(true);
      if (!place.ok) return;

      svc.handleMoveFurniture('s1', { furnitureId: place.data.id, x: 99, y: 99 }); // fails

      const f = svc.getFurnitureList().find((f) => f.id === place.data.id);
      expect(f?.x).toBe(0);
      expect(f?.y).toBe(0);
    });

    it('self-exclusion: moving 2x2 furniture one tile over does not collide with itself', () => {
      // dark_wood_coffee_table (2x2) at (0,2): footprint (0,2),(1,2),(0,3),(1,3)
      // move to (1,2): footprint (1,2),(2,2),(1,3),(2,3)
      // without self-exclusion (1,2) and (1,3) would be "occupied" by the table itself → fail
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');
      const place = svc.handlePlaceFurniture('s1', { catalogCode: 'dark_wood_coffee_table', x: 0, y: 2, rotation: 0 });
      expect(place.ok).toBe(true);
      if (!place.ok) return;

      const result = svc.handleMoveFurniture('s1', { furnitureId: place.data.id, x: 1, y: 2 });

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.x).toBe(1);
        expect(result.data.y).toBe(2);
      }
    });

    it('preserves current rotation when rotation is not in payload', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');
      const place = svc.handlePlaceFurniture('s1', { catalogCode: 'red_executive_chair', x: 0, y: 0, rotation: 4 });
      expect(place.ok).toBe(true);
      if (!place.ok) return;

      const result = svc.handleMoveFurniture('s1', { furnitureId: place.data.id, x: 2, y: 0 });

      expect(result.ok).toBe(true);
      if (result.ok) expect(result.data.rotation).toBe(4);
    });

    it('can change rotation during move when rotation is specified in payload', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');
      const place = svc.handlePlaceFurniture('s1', { catalogCode: 'red_executive_chair', x: 0, y: 0, rotation: 0 });
      expect(place.ok).toBe(true);
      if (!place.ok) return;

      const result = svc.handleMoveFurniture('s1', { furnitureId: place.data.id, x: 2, y: 0, rotation: 6 });

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.x).toBe(2);
        expect(result.data.rotation).toBe(6);
      }
    });
  });

  // ─── FASE 8E: HotelRoom Colyseus move integration ─────────────────────────

  describe('HotelRoom MOVE_FURNITURE Colyseus integration', () => {
    it('MOVE_FURNITURE updates x/y in Colyseus state', () => {
      const room = new HotelRoom();
      room.onCreate();
      room.onJoin({ sessionId: 'session1' } as any, { username: 'trader' });

      const client = { sessionId: 'session1', send: () => {} } as any;
      (room as any).handlePlaceFurniture(client, { catalogCode: 'red_executive_chair', x: 1, y: 4, rotation: 0 });

      const placed = [...room.state.furniture.values()].find(
        (f) => f.catalogCode === 'red_executive_chair' && f.x === 1,
      );
      expect(placed).toBeDefined();
      if (!placed) return;

      // (2,4) is a free tile in row 4 — (3,4) is occupied by the initial green_leather_sofa
      (room as any).handleMoveFurniture(client, { furnitureId: placed.id, x: 2, y: 4 });

      const updated = room.state.furniture.get(placed.id);
      expect(updated?.x).toBe(2);
      expect(updated?.y).toBe(4);
    });

    it('MOVE_FURNITURE does NOT change inventory in Colyseus state', () => {
      const room = new HotelRoom();
      room.onCreate();
      room.onJoin({ sessionId: 'session1' } as any, { username: 'trader' });

      const client = { sessionId: 'session1', send: () => {} } as any;
      (room as any).handlePlaceFurniture(client, { catalogCode: 'red_executive_chair', x: 1, y: 4, rotation: 0 });
      const qtyAfterPlace = room.state.inventories.get('session1')?.items.get('red_executive_chair')?.quantity;

      const placed = [...room.state.furniture.values()].find(
        (f) => f.catalogCode === 'red_executive_chair' && f.x === 1,
      );
      if (!placed) return;

      (room as any).handleMoveFurniture(client, { furnitureId: placed.id, x: 3, y: 4 });

      expect(room.state.inventories.get('session1')?.items.get('red_executive_chair')?.quantity).toBe(qtyAfterPlace);
    });

    it('MOVE_FURNITURE invalid payload sends error to client', () => {
      const room = new HotelRoom();
      room.onCreate();
      room.onJoin({ sessionId: 'session1' } as any, { username: 'trader' });

      const errors: { code: string }[] = [];
      const client = {
        sessionId: 'session1',
        send: (_evt: string, data: any) => { errors.push(data); },
      } as any;

      (room as any).handleMoveFurniture(client, { furnitureId: '', x: 1, y: 0 });

      expect(errors.length).toBeGreaterThan(0);
    });

    it('MOVE_FURNITURE x/y are serializable for clients after move', () => {
      const room = new HotelRoom();
      room.onCreate();
      room.onJoin({ sessionId: 'session1' } as any, { username: 'trader' });

      const client = { sessionId: 'session1', send: () => {} } as any;
      (room as any).handlePlaceFurniture(client, { catalogCode: 'red_executive_chair', x: 1, y: 4, rotation: 0 });

      const placed = [...room.state.furniture.values()].find(
        (f) => f.catalogCode === 'red_executive_chair' && f.x === 1,
      );
      if (!placed) return;

      (room as any).handleMoveFurniture(client, { furnitureId: placed.id, x: 2, y: 5 });

      const decoded = new HotelRoomState();
      decoded.decode(room.state.encodeAll());

      const moved = decoded.furniture.get(placed.id);
      expect(moved?.x).toBe(2);
      expect(moved?.y).toBe(5);
    });
  });

  // ─── FASE 8D: handleRotateFurniture ──────────────────────────────────────

  describe('handleRotateFurniture', () => {
    it('rotates own furniture successfully', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');
      const place = svc.handlePlaceFurniture('s1', { catalogCode: 'red_executive_chair', x: 1, y: 0, rotation: 0 });
      expect(place.ok).toBe(true);
      if (!place.ok) return;

      const result = svc.handleRotateFurniture('s1', { furnitureId: place.data.id, rotation: 2 });

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.data.rotation).toBe(2);
        expect(result.data.id).toBe(place.data.id);
      }
    });

    it('rotation is updated in getFurnitureList after rotate', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');
      const place = svc.handlePlaceFurniture('s1', { catalogCode: 'red_executive_chair', x: 1, y: 0, rotation: 0 });
      expect(place.ok).toBe(true);
      if (!place.ok) return;

      svc.handleRotateFurniture('s1', { furnitureId: place.data.id, rotation: 4 });

      const f = svc.getFurnitureList().find((f) => f.id === place.data.id);
      expect(f?.rotation).toBe(4);
    });

    it('no-op when same rotation returns success without changing state', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');
      const place = svc.handlePlaceFurniture('s1', { catalogCode: 'red_executive_chair', x: 1, y: 0, rotation: 2 });
      expect(place.ok).toBe(true);
      if (!place.ok) return;

      const result = svc.handleRotateFurniture('s1', { furnitureId: place.data.id, rotation: 2 });

      expect(result.ok).toBe(true);
      if (result.ok) expect(result.data.rotation).toBe(2);
      // Furniture list is unchanged
      expect(svc.getFurnitureList().find((f) => f.id === place.data.id)?.rotation).toBe(2);
    });

    it('returns NOT_JOINED for unknown user', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);

      const result = svc.handleRotateFurniture('ghost', { furnitureId: 'any-id', rotation: 2 });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe('NOT_JOINED');
    });

    it('returns INVALID_PAYLOAD for empty furnitureId', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');

      const result = svc.handleRotateFurniture('s1', { furnitureId: '', rotation: 2 });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe('INVALID_PAYLOAD');
    });

    it('returns INVALID_PAYLOAD when rotation is not a number', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');

      const result = svc.handleRotateFurniture('s1', {
        furnitureId: 'any-id',
        rotation: 'two' as unknown as number,
      });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe('INVALID_PAYLOAD');
    });

    it('returns INVALID_ROTATION for odd rotation values (e.g., 1, 3, 5, 7)', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');

      for (const r of [1, 3, 5, 7]) {
        const result = svc.handleRotateFurniture('s1', { furnitureId: 'any-id', rotation: r });
        expect(result.ok).toBe(false);
        if (!result.ok) expect(result.code).toBe('INVALID_ROTATION');
      }
    });

    it('returns INVALID_ROTATION for negative rotation', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');

      const result = svc.handleRotateFurniture('s1', { furnitureId: 'any-id', rotation: -2 });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe('INVALID_ROTATION');
    });

    it('returns FURNITURE_NOT_FOUND for unknown furniture id', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');

      const result = svc.handleRotateFurniture('s1', { furnitureId: 'nonexistent-id', rotation: 2 });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe('FURNITURE_NOT_FOUND');
    });

    it('returns SYSTEM_FURNITURE for initial system furniture', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG, [
        { id: 'initial-sofa', catalogCode: 'red_executive_chair', x: 1, y: 0, rotation: 0, ownerUserId: 'system', state: 0 },
      ]);
      svc.addUser('s1', 'trader');

      const result = svc.handleRotateFurniture('s1', { furnitureId: 'initial-sofa', rotation: 2 });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe('SYSTEM_FURNITURE');
    });

    it('returns NOT_OWNER when furniture belongs to another user', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG, [
        { id: 'others-chair', catalogCode: 'red_executive_chair', x: 2, y: 0, rotation: 0, ownerUserId: 's2', state: 0 },
      ]);
      svc.addUser('s1', 'trader');

      const result = svc.handleRotateFurniture('s1', { furnitureId: 'others-chair', rotation: 2 });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe('NOT_OWNER');
    });

    it('returns INVALID_PLACEMENT when rotation causes footprint out of bounds', () => {
      // green_leather_sofa is 3x1; at (0,3) rotation=0 footprint=(0,3),(1,3),(2,3) — valid
      // rotating to rotation=2 (1x3) gives footprint=(0,3),(0,4),(0,5) — y=5 is out of TEST_ROOM (5 rows)
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');
      const place = svc.handlePlaceFurniture('s1', { catalogCode: 'green_leather_sofa', x: 0, y: 3, rotation: 0 });
      expect(place.ok).toBe(true);
      if (!place.ok) return;

      const result = svc.handleRotateFurniture('s1', { furnitureId: place.data.id, rotation: 2 });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe('INVALID_PLACEMENT');
    });

    it('returns INVALID_PLACEMENT when rotation causes collision with other furniture', () => {
      // sofa at (0,0) rotation=0 occupies (0,0),(1,0),(2,0)
      // chair at (0,1) occupies (0,1)
      // rotating sofa to rotation=2 would give footprint (0,0),(0,1),(0,2) — (0,1) occupied by chair
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');
      const placesofa = svc.handlePlaceFurniture('s1', { catalogCode: 'green_leather_sofa', x: 0, y: 0, rotation: 0 });
      expect(placesofa.ok).toBe(true);
      if (!placesofa.ok) return;
      const placechair = svc.handlePlaceFurniture('s1', { catalogCode: 'red_executive_chair', x: 0, y: 1, rotation: 0 });
      expect(placechair.ok).toBe(true);
      if (!placechair.ok) return;

      const result = svc.handleRotateFurniture('s1', { furnitureId: placesofa.data.id, rotation: 2 });

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe('INVALID_PLACEMENT');
    });

    it('self-exclusion: rotating to same-footprint rotation (0→4) succeeds', () => {
      // green_leather_sofa (3x1): rotation 0 and 4 both occupy the same footprint
      // Without self-exclusion the placed sofa would conflict with the rotation=4 candidate
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');
      const place = svc.handlePlaceFurniture('s1', { catalogCode: 'green_leather_sofa', x: 0, y: 0, rotation: 0 });
      expect(place.ok).toBe(true);
      if (!place.ok) return;

      const result = svc.handleRotateFurniture('s1', { furnitureId: place.data.id, rotation: 4 });

      expect(result.ok).toBe(true);
      if (result.ok) expect(result.data.rotation).toBe(4);
    });

    it('accepts each of the four valid rotations (0, 2, 4, 6)', () => {
      // red_executive_chair is 1x1 — all rotations produce the same 1-tile footprint
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');
      const place = svc.handlePlaceFurniture('s1', { catalogCode: 'red_executive_chair', x: 1, y: 0, rotation: 0 });
      expect(place.ok).toBe(true);
      if (!place.ok) return;

      for (const r of [2, 4, 6, 0]) {
        const result = svc.handleRotateFurniture('s1', { furnitureId: place.data.id, rotation: r });
        expect(result.ok).toBe(true);
        if (result.ok) expect(result.data.rotation).toBe(r);
      }
    });

    it('furniture rotation is NOT changed when rotation fails', () => {
      const svc = new HotelRoomService(TEST_ROOM, FURNITURE_CATALOG);
      svc.addUser('s1', 'trader');
      const place = svc.handlePlaceFurniture('s1', { catalogCode: 'green_leather_sofa', x: 0, y: 3, rotation: 0 });
      expect(place.ok).toBe(true);
      if (!place.ok) return;

      svc.handleRotateFurniture('s1', { furnitureId: place.data.id, rotation: 2 }); // out-of-bounds

      const f = svc.getFurnitureList().find((f) => f.id === place.data.id);
      expect(f?.rotation).toBe(0); // unchanged
    });
  });

  // ─── FASE 8D: HotelRoom Colyseus rotate integration ────────────────────────

  describe('HotelRoom ROTATE_FURNITURE Colyseus integration', () => {
    it('ROTATE_FURNITURE updates rotation in Colyseus state', () => {
      const room = new HotelRoom();
      room.onCreate();
      room.onJoin({ sessionId: 'session1' } as any, { username: 'trader' });

      const client = { sessionId: 'session1', send: () => {} } as any;
      (room as any).handlePlaceFurniture(client, { catalogCode: 'red_executive_chair', x: 1, y: 4, rotation: 0 });

      const placed = [...room.state.furniture.values()].find(
        (f) => f.catalogCode === 'red_executive_chair' && f.x === 1,
      );
      expect(placed).toBeDefined();
      if (!placed) return;

      (room as any).handleRotateFurniture(client, { furnitureId: placed.id, rotation: 2 });

      expect(room.state.furniture.get(placed.id)?.rotation).toBe(2);
    });

    it('ROTATE_FURNITURE invalid payload sends error to client', () => {
      const room = new HotelRoom();
      room.onCreate();
      room.onJoin({ sessionId: 'session1' } as any, { username: 'trader' });

      const errors: { code: string }[] = [];
      const client = {
        sessionId: 'session1',
        send: (_evt: string, data: any) => { errors.push(data); },
      } as any;

      (room as any).handleRotateFurniture(client, { furnitureId: '', rotation: 2 });

      expect(errors.length).toBeGreaterThan(0);
    });

    it('ROTATE_FURNITURE rotation is serializable for clients after rotate', () => {
      const room = new HotelRoom();
      room.onCreate();
      room.onJoin({ sessionId: 'session1' } as any, { username: 'trader' });

      const client = { sessionId: 'session1', send: () => {} } as any;
      (room as any).handlePlaceFurniture(client, { catalogCode: 'red_executive_chair', x: 1, y: 4, rotation: 0 });

      const placed = [...room.state.furniture.values()].find(
        (f) => f.catalogCode === 'red_executive_chair' && f.x === 1,
      );
      if (!placed) return;

      (room as any).handleRotateFurniture(client, { furnitureId: placed.id, rotation: 6 });

      const decoded = new HotelRoomState();
      decoded.decode(room.state.encodeAll());

      expect(decoded.furniture.get(placed.id)?.rotation).toBe(6);
    });
  });

  // ─── FASE 8C: HotelRoom Colyseus pickup integration ───────────────────────

  describe('HotelRoom PICKUP_FURNITURE Colyseus integration', () => {
    it('PICKUP_FURNITURE removes furniture from Colyseus state', () => {
      const room = new HotelRoom();
      room.onCreate();
      room.onJoin({ sessionId: 'session1' } as any, { username: 'trader' });

      const client = { sessionId: 'session1', send: () => {} } as any;
      (room as any).handlePlaceFurniture(client, { catalogCode: 'red_executive_chair', x: 1, y: 4, rotation: 0 });

      const placed = [...room.state.furniture.values()].find(
        (f) => f.catalogCode === 'red_executive_chair' && f.x === 1,
      );
      expect(placed).toBeDefined();
      if (!placed) return;

      (room as any).handlePickupFurniture(client, { furnitureId: placed.id });

      expect(room.state.furniture.has(placed.id)).toBe(false);
    });

    it('PICKUP_FURNITURE increments inventory in Colyseus state', () => {
      const room = new HotelRoom();
      room.onCreate();
      room.onJoin({ sessionId: 'session1' } as any, { username: 'trader' });

      const client = { sessionId: 'session1', send: () => {} } as any;
      (room as any).handlePlaceFurniture(client, { catalogCode: 'red_executive_chair', x: 1, y: 4, rotation: 0 });
      expect(room.state.inventories.get('session1')?.items.get('red_executive_chair')?.quantity).toBe(0);

      const placed = [...room.state.furniture.values()].find(
        (f) => f.catalogCode === 'red_executive_chair' && f.x === 1,
      );
      if (!placed) return;

      (room as any).handlePickupFurniture(client, { furnitureId: placed.id });

      expect(room.state.inventories.get('session1')?.items.get('red_executive_chair')?.quantity).toBe(1);
    });

    it('PICKUP_FURNITURE invalid payload sends error to client', () => {
      const room = new HotelRoom();
      room.onCreate();
      room.onJoin({ sessionId: 'session1' } as any, { username: 'trader' });

      const errors: { code: string }[] = [];
      const client = {
        sessionId: 'session1',
        send: (_evt: string, data: any) => { errors.push(data); },
      } as any;

      (room as any).handlePickupFurniture(client, { furnitureId: '' });

      expect(errors.length).toBeGreaterThan(0);
    });

    it('PICKUP_FURNITURE state is serializable for clients after pickup', () => {
      const room = new HotelRoom();
      room.onCreate();
      room.onJoin({ sessionId: 'session1' } as any, { username: 'trader' });

      const client = { sessionId: 'session1', send: () => {} } as any;
      (room as any).handlePlaceFurniture(client, { catalogCode: 'red_executive_chair', x: 1, y: 4, rotation: 0 });

      const placed = [...room.state.furniture.values()].find(
        (f) => f.catalogCode === 'red_executive_chair' && f.x === 1,
      );
      if (!placed) return;

      (room as any).handlePickupFurniture(client, { furnitureId: placed.id });

      const decoded = new HotelRoomState();
      decoded.decode(room.state.encodeAll());

      expect(decoded.furniture.has(placed.id)).toBe(false);
      expect(decoded.inventories.get('session1')?.items.get('red_executive_chair')?.quantity).toBe(1);
    });
  });
});
