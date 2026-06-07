import { FURNITURE_CATALOG } from '@hotel-exchange/assets-metadata';
import { EXCHANGE_LOBBY_01 } from '@hotel-exchange/shared';
import type { FurnitureCatalog, FurnitureCatalogItem } from '@hotel-exchange/room-engine';
import { closeDbPool, defaultDb, type DbExecutor } from './client';
import { createDeterministicUuid } from './ids';

export interface SeedUserRow {
  id: string;
  username: string;
  displayName: string;
}

export interface SeedRoomRow {
  id: string;
  code: string;
  name: string;
  modelCode: string;
  floorMap: string;
  spawnX: number;
  spawnY: number;
  spawnDirection: number;
}

export interface FurnitureCatalogSeedRow {
  id: string;
  code: string;
  name: string;
  width: number;
  height: number;
  blocksMovement: boolean;
  canSit: boolean;
  canWalk: boolean;
  canStack: boolean;
  defaultDirection: number;
  spriteKey: string | null;
  spritePath: string | null;
  renderOffsetX: number;
  renderOffsetY: number;
  depthOffset: number;
  scale: number | null;
  anchorX: number | null;
  anchorY: number | null;
}

export interface InventorySeedRow {
  id: string;
  userId: string;
  catalogCode: string;
  quantity: number;
}

export interface SeedSummary {
  users: number;
  rooms: number;
  furnitureCatalog: number;
  userInventory: number;
  roomFurniture: number;
}

const USER_SEEDS: Array<Omit<SeedUserRow, 'id'>> = [
  { username: 'trader', displayName: 'Trader' },
  { username: 'broker', displayName: 'Broker' },
];

const INVENTORY_SEEDS: Record<string, Array<{ catalogCode: string; quantity: number }>> = {
  trader: [
    { catalogCode: 'green_leather_sofa', quantity: 1 },
    { catalogCode: 'dark_wood_coffee_table', quantity: 1 },
    { catalogCode: 'red_executive_chair', quantity: 1 },
    { catalogCode: 'table_silo_med', quantity: 1 },
  ],
  broker: [
    { catalogCode: 'dark_wood_coffee_table', quantity: 1 },
    { catalogCode: 'red_executive_chair', quantity: 1 },
    { catalogCode: 'table_silo_med', quantity: 1 },
  ],
};

export function buildUserSeedRows(): SeedUserRow[] {
  return USER_SEEDS.map((user) => ({
    id: createDeterministicUuid(`user:${user.username}`),
    ...user,
  }));
}

export function buildRoomSeedRows(): SeedRoomRow[] {
  return [
    {
      id: createDeterministicUuid(`room:${EXCHANGE_LOBBY_01.code}`),
      code: EXCHANGE_LOBBY_01.code,
      name: EXCHANGE_LOBBY_01.name,
      modelCode: EXCHANGE_LOBBY_01.code,
      floorMap: EXCHANGE_LOBBY_01.floorMap,
      spawnX: EXCHANGE_LOBBY_01.spawnX,
      spawnY: EXCHANGE_LOBBY_01.spawnY,
      spawnDirection: EXCHANGE_LOBBY_01.spawnDirection,
    },
  ];
}

export function buildFurnitureCatalogSeedRows(
  catalog: FurnitureCatalog = FURNITURE_CATALOG,
): FurnitureCatalogSeedRow[] {
  return Object.values(catalog)
    .sort((a, b) => a.code.localeCompare(b.code))
    .map((item: FurnitureCatalogItem) => ({
      id: createDeterministicUuid(`furniture_catalog:${item.code}`),
      code: item.code,
      name: item.name,
      width: item.width,
      height: item.height,
      blocksMovement: item.blocksMovement,
      canSit: item.canSit,
      canWalk: item.canWalk,
      canStack: item.canStack,
      defaultDirection: item.defaultDirection,
      spriteKey: item.spriteKey || null,
      spritePath: item.spritePath || null,
      renderOffsetX: item.renderOffsetX,
      renderOffsetY: item.renderOffsetY,
      depthOffset: item.depthOffset,
      scale: item.scale ?? null,
      anchorX: item.anchorX ?? null,
      anchorY: item.anchorY ?? null,
    }));
}

export function buildInventorySeedRows(
  users: SeedUserRow[],
  catalog: FurnitureCatalog = FURNITURE_CATALOG,
): InventorySeedRow[] {
  return users.flatMap((user) => {
    const seeds = INVENTORY_SEEDS[user.username] ?? [];

    return seeds
      .filter((seed) => Boolean(catalog[seed.catalogCode]))
      .map((seed) => ({
        id: createDeterministicUuid(`user_inventory:${user.id}:${seed.catalogCode}`),
        userId: user.id,
        catalogCode: seed.catalogCode,
        quantity: seed.quantity,
      }));
  });
}

export async function seedDatabase(db: DbExecutor = defaultDb): Promise<SeedSummary> {
  const userRows = buildUserSeedRows();
  const persistedUsers: SeedUserRow[] = [];

  for (const user of userRows) {
    const result = await db.query<{ id: string; username: string; display_name: string }>(
      `
        INSERT INTO users (id, username, display_name)
        VALUES ($1, $2, $3)
        ON CONFLICT (username) DO UPDATE
          SET display_name = EXCLUDED.display_name,
              updated_at = now()
        RETURNING id, username, display_name
      `,
      [user.id, user.username, user.displayName],
    );
    const row = result.rows[0];
    persistedUsers.push({ id: row.id, username: row.username, displayName: row.display_name });
  }

  const roomRows = buildRoomSeedRows();
  for (const room of roomRows) {
    await db.query(
      `
        INSERT INTO rooms (id, code, name, model_code, floor_map, spawn_x, spawn_y, spawn_direction)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        ON CONFLICT (code) DO UPDATE
          SET name = EXCLUDED.name,
              model_code = EXCLUDED.model_code,
              floor_map = EXCLUDED.floor_map,
              spawn_x = EXCLUDED.spawn_x,
              spawn_y = EXCLUDED.spawn_y,
              spawn_direction = EXCLUDED.spawn_direction,
              updated_at = now()
      `,
      [
        room.id,
        room.code,
        room.name,
        room.modelCode,
        room.floorMap,
        room.spawnX,
        room.spawnY,
        room.spawnDirection,
      ],
    );
  }

  const catalogRows = buildFurnitureCatalogSeedRows();
  for (const item of catalogRows) {
    await db.query(
      `
        INSERT INTO furniture_catalog (
          id, code, name, width, height, blocks_movement, can_sit, can_walk, can_stack,
          default_direction, sprite_key, sprite_path, render_offset_x, render_offset_y,
          depth_offset, scale, anchor_x, anchor_y
        )
        VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9,
          $10, $11, $12, $13, $14, $15, $16, $17, $18
        )
        ON CONFLICT (code) DO UPDATE
          SET name = EXCLUDED.name,
              width = EXCLUDED.width,
              height = EXCLUDED.height,
              blocks_movement = EXCLUDED.blocks_movement,
              can_sit = EXCLUDED.can_sit,
              can_walk = EXCLUDED.can_walk,
              can_stack = EXCLUDED.can_stack,
              default_direction = EXCLUDED.default_direction,
              sprite_key = EXCLUDED.sprite_key,
              sprite_path = EXCLUDED.sprite_path,
              render_offset_x = EXCLUDED.render_offset_x,
              render_offset_y = EXCLUDED.render_offset_y,
              depth_offset = EXCLUDED.depth_offset,
              scale = EXCLUDED.scale,
              anchor_x = EXCLUDED.anchor_x,
              anchor_y = EXCLUDED.anchor_y,
              updated_at = now()
      `,
      [
        item.id,
        item.code,
        item.name,
        item.width,
        item.height,
        item.blocksMovement,
        item.canSit,
        item.canWalk,
        item.canStack,
        item.defaultDirection,
        item.spriteKey,
        item.spritePath,
        item.renderOffsetX,
        item.renderOffsetY,
        item.depthOffset,
        item.scale,
        item.anchorX,
        item.anchorY,
      ],
    );
  }

  const inventoryRows = buildInventorySeedRows(persistedUsers);
  for (const item of inventoryRows) {
    await db.query(
      `
        INSERT INTO user_inventory (id, user_id, catalog_code, quantity)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (user_id, catalog_code) DO UPDATE
          SET quantity = EXCLUDED.quantity,
              updated_at = now()
      `,
      [item.id, item.userId, item.catalogCode, item.quantity],
    );
  }

  return {
    users: persistedUsers.length,
    rooms: roomRows.length,
    furnitureCatalog: catalogRows.length,
    userInventory: inventoryRows.length,
    roomFurniture: 0,
  };
}

async function main(): Promise<void> {
  const summary = await seedDatabase();
  console.log(
    `[db:seed] users=${summary.users} rooms=${summary.rooms} furnitureCatalog=${summary.furnitureCatalog} userInventory=${summary.userInventory} roomFurniture=${summary.roomFurniture}`,
  );
}

if (require.main === module) {
  main()
    .catch((error) => {
      console.error('[db:seed] failed');
      console.error(error);
      process.exitCode = 1;
    })
    .finally(() => {
      void closeDbPool();
    });
}
