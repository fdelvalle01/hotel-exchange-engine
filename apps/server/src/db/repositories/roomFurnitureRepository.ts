import { defaultDb, type DbExecutor } from '../client';

export interface RoomFurnitureDbRow {
  id: string;
  roomId: string;
  catalogCode: string;
  ownerUserId: string | null;
  x: number;
  y: number;
  rotation: number;
  state: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

export async function listRoomFurniture(
  roomId: string,
  db: DbExecutor = defaultDb,
): Promise<RoomFurnitureDbRow[]> {
  const result = await db.query<RoomFurnitureDbRow>(
    `
      SELECT
        id,
        room_id AS "roomId",
        catalog_code AS "catalogCode",
        owner_user_id AS "ownerUserId",
        x,
        y,
        rotation,
        state,
        created_at AS "createdAt",
        updated_at AS "updatedAt"
      FROM room_furniture
      WHERE room_id = $1
      ORDER BY created_at ASC, id ASC
    `,
    [roomId],
  );

  return result.rows;
}
