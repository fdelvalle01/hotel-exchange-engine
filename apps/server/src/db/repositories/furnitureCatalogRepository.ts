import { defaultDb, type DbExecutor } from '../client';

export interface FurnitureCatalogDbRow {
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
  createdAt: Date;
  updatedAt: Date;
}

const FURNITURE_CATALOG_SELECT = `
  SELECT
    id,
    code,
    name,
    width,
    height,
    blocks_movement AS "blocksMovement",
    can_sit AS "canSit",
    can_walk AS "canWalk",
    can_stack AS "canStack",
    default_direction AS "defaultDirection",
    sprite_key AS "spriteKey",
    sprite_path AS "spritePath",
    render_offset_x AS "renderOffsetX",
    render_offset_y AS "renderOffsetY",
    depth_offset AS "depthOffset",
    scale::float8 AS scale,
    anchor_x::float8 AS "anchorX",
    anchor_y::float8 AS "anchorY",
    created_at AS "createdAt",
    updated_at AS "updatedAt"
  FROM furniture_catalog
`;

export async function listFurnitureCatalog(
  db: DbExecutor = defaultDb,
): Promise<FurnitureCatalogDbRow[]> {
  const result = await db.query<FurnitureCatalogDbRow>(
    `${FURNITURE_CATALOG_SELECT} ORDER BY code ASC`,
  );

  return result.rows;
}

export async function findFurnitureCatalogByCode(
  code: string,
  db: DbExecutor = defaultDb,
): Promise<FurnitureCatalogDbRow | null> {
  const result = await db.query<FurnitureCatalogDbRow>(
    `${FURNITURE_CATALOG_SELECT} WHERE code = $1`,
    [code],
  );

  return result.rows[0] ?? null;
}
