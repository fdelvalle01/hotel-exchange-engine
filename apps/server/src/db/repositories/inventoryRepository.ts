import { defaultDb, type DbExecutor } from '../client';

export interface InventoryDbRow {
  id: string;
  userId: string;
  catalogCode: string;
  quantity: number;
  createdAt: Date;
  updatedAt: Date;
}

export async function listInventoryByUserId(
  userId: string,
  db: DbExecutor = defaultDb,
): Promise<InventoryDbRow[]> {
  const result = await db.query<InventoryDbRow>(
    `
      SELECT
        id,
        user_id AS "userId",
        catalog_code AS "catalogCode",
        quantity,
        created_at AS "createdAt",
        updated_at AS "updatedAt"
      FROM user_inventory
      WHERE user_id = $1
      ORDER BY catalog_code ASC
    `,
    [userId],
  );

  return result.rows;
}
