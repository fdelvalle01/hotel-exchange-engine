import { defaultDb, type DbExecutor } from '../client';

export interface RoomDbRow {
  id: string;
  code: string;
  name: string;
  modelCode: string;
  floorMap: string;
  spawnX: number;
  spawnY: number;
  spawnDirection: number;
  createdAt: Date;
  updatedAt: Date;
}

export async function findRoomByCode(
  code: string,
  db: DbExecutor = defaultDb,
): Promise<RoomDbRow | null> {
  const result = await db.query<RoomDbRow>(
    `
      SELECT
        id,
        code,
        name,
        model_code AS "modelCode",
        floor_map AS "floorMap",
        spawn_x AS "spawnX",
        spawn_y AS "spawnY",
        spawn_direction AS "spawnDirection",
        created_at AS "createdAt",
        updated_at AS "updatedAt"
      FROM rooms
      WHERE code = $1
    `,
    [code],
  );

  return result.rows[0] ?? null;
}
