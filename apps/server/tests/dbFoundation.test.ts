import { readFileSync } from 'fs';
import { join } from 'path';
import { Pool } from 'pg';
import { describe, expect, it } from 'vitest';
import { FURNITURE_CATALOG } from '@hotel-exchange/assets-metadata';
import { EXCHANGE_LOBBY_01 } from '@hotel-exchange/shared';
import {
  buildFurnitureCatalogSeedRows,
  buildInventorySeedRows,
  buildRoomSeedRows,
  buildUserSeedRows,
  createDeterministicUuid,
  readMigrationFiles,
  runMigrations,
  seedDatabase,
} from '../src/db';
import {
  findFurnitureCatalogByCode,
  findRoomByCode,
  findUserByUsername,
  listFurnitureCatalog,
  listInventoryByUserId,
  listRoomFurniture,
} from '../src/db/repositories';

describe('PostgreSQL persistence foundation', () => {
  it('defines the initial schema migration with FASE 9A tables and indexes', () => {
    const migrations = readMigrationFiles();
    const initial = migrations.find((migration) => migration.filename === '001_initial_schema.sql');

    expect(initial).toBeDefined();
    expect(initial?.sql).toContain('CREATE TABLE IF NOT EXISTS users');
    expect(initial?.sql).toContain('CREATE TABLE IF NOT EXISTS rooms');
    expect(initial?.sql).toContain('CREATE TABLE IF NOT EXISTS furniture_catalog');
    expect(initial?.sql).toContain('CREATE TABLE IF NOT EXISTS room_furniture');
    expect(initial?.sql).toContain('CREATE TABLE IF NOT EXISTS user_inventory');
    expect(initial?.sql).toContain('idx_room_furniture_room_id');
    expect(initial?.sql).toContain('idx_user_inventory_catalog_code');
  });

  it('keeps migration SQL in the expected source location', () => {
    const sql = readFileSync(
      join(process.cwd(), 'src/db/migrations/001_initial_schema.sql'),
      'utf8',
    );

    expect(sql).toContain('UNIQUE(user_id, catalog_code)');
  });

  it('builds deterministic UUIDs for idempotent seeds', () => {
    const first = createDeterministicUuid('user:trader');
    const second = createDeterministicUuid('user:trader');

    expect(first).toBe(second);
    expect(first).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  it('builds furniture catalog seed rows from assets metadata', () => {
    const rows = buildFurnitureCatalogSeedRows();
    const codes = rows.map((row) => row.code);

    expect(codes).toEqual(Object.keys(FURNITURE_CATALOG).sort());
    expect(codes).toEqual([
      'dark_wood_coffee_table',
      'floor_rug_small',
      'green_leather_sofa',
      'red_executive_chair',
      'table_silo_med',
    ]);

    for (const row of rows) {
      expect(row.id).toMatch(/^[0-9a-f-]{36}$/);
      expect(row.width).toBeGreaterThan(0);
      expect(row.height).toBeGreaterThan(0);
      expect(row.name).toBeTruthy();
    }
  });

  it('builds room seed rows from the shared lobby floor map', () => {
    const [room] = buildRoomSeedRows();

    expect(room.code).toBe('exchange_lobby_01');
    expect(room.name).toBe('Main Lobby');
    expect(room.modelCode).toBe(EXCHANGE_LOBBY_01.code);
    expect(room.floorMap).toBe(EXCHANGE_LOBBY_01.floorMap);
    expect(room.spawnX).toBe(EXCHANGE_LOBBY_01.spawnX);
    expect(room.spawnY).toBe(EXCHANGE_LOBBY_01.spawnY);
    expect(room.spawnDirection).toBe(EXCHANGE_LOBBY_01.spawnDirection);
  });

  it('builds trader and broker inventory seed rows without room furniture seeds', () => {
    const users = buildUserSeedRows();
    const inventory = buildInventorySeedRows(users);

    expect(users.map((user) => user.username)).toEqual(['trader', 'broker']);
    expect(inventory).toHaveLength(7);
    expect(inventory.filter((item) => item.userId === users[0].id)).toHaveLength(4);
    expect(inventory.filter((item) => item.userId === users[1].id)).toHaveLength(3);
    expect(inventory.some((item) => item.catalogCode === 'floor_rug_small')).toBe(false);
  });

  it('exports repository query functions without connecting to the DB', () => {
    expect(typeof findUserByUsername).toBe('function');
    expect(typeof findRoomByCode).toBe('function');
    expect(typeof listFurnitureCatalog).toBe('function');
    expect(typeof findFurnitureCatalogByCode).toBe('function');
    expect(typeof listInventoryByUserId).toBe('function');
    expect(typeof listRoomFurniture).toBe('function');
  });
});

describe('PostgreSQL integration smoke', () => {
  const databaseUrlTest = process.env.DATABASE_URL_TEST;

  (databaseUrlTest ? it : it.skip)(
    'migrates, seeds, and reads core rows when DATABASE_URL_TEST is set',
    async () => {
      const pool = new Pool({ connectionString: databaseUrlTest });

      try {
        await runMigrations(pool);
        const summary = await seedDatabase(pool);

        expect(summary.users).toBe(2);
        expect(summary.rooms).toBe(1);
        expect(summary.furnitureCatalog).toBe(Object.keys(FURNITURE_CATALOG).length);
        expect(summary.userInventory).toBe(7);
        expect(summary.roomFurniture).toBe(0);

        const trader = await findUserByUsername('trader', pool);
        expect(trader?.displayName).toBe('Trader');

        const room = await findRoomByCode('exchange_lobby_01', pool);
        expect(room?.floorMap).toBe(EXCHANGE_LOBBY_01.floorMap);

        const catalog = await listFurnitureCatalog(pool);
        expect(catalog.map((item) => item.code)).toContain('table_silo_med');

        const inventory = await listInventoryByUserId(trader!.id, pool);
        expect(inventory.map((item) => item.catalogCode)).toContain('green_leather_sofa');
      } finally {
        await pool.end();
      }
    },
    30_000,
  );
});
