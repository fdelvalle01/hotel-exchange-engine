import { defaultDb, type DbExecutor } from '../client';
import { createDeterministicUuid } from '../ids';

export interface UserDbRow {
  id: string;
  username: string;
  displayName: string;
  createdAt: Date;
  updatedAt: Date;
}

export async function findUserByUsername(
  username: string,
  db: DbExecutor = defaultDb,
): Promise<UserDbRow | null> {
  const result = await db.query<UserDbRow>(
    `
      SELECT
        id,
        username,
        display_name AS "displayName",
        created_at AS "createdAt",
        updated_at AS "updatedAt"
      FROM users
      WHERE username = $1
    `,
    [username],
  );

  return result.rows[0] ?? null;
}

export async function createUserIfMissing(
  username: string,
  displayName: string,
  db: DbExecutor = defaultDb,
): Promise<UserDbRow> {
  const normalizedUsername = username.trim();
  if (!normalizedUsername) {
    throw new Error('username is required');
  }

  const result = await db.query<UserDbRow>(
    `
      INSERT INTO users (id, username, display_name)
      VALUES ($1, $2, $3)
      ON CONFLICT (username) DO UPDATE
        SET display_name = users.display_name
      RETURNING
        id,
        username,
        display_name AS "displayName",
        created_at AS "createdAt",
        updated_at AS "updatedAt"
    `,
    [
      createDeterministicUuid(`user:${normalizedUsername.toLowerCase()}`),
      normalizedUsername,
      displayName,
    ],
  );

  return result.rows[0];
}
