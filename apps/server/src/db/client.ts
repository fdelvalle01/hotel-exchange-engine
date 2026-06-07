import { Pool, type QueryResult, type QueryResultRow } from 'pg';

export interface DbExecutor {
  query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: readonly unknown[],
  ): Promise<QueryResult<T>>;
}

let defaultPool: Pool | undefined;

export function createDbPool(databaseUrl = process.env.DATABASE_URL): Pool {
  if (!databaseUrl) {
    throw new Error(
      'DATABASE_URL is required for database operations. Copy .env.example to .env or set DATABASE_URL before running DB scripts.',
    );
  }

  return new Pool({ connectionString: databaseUrl });
}

export function getDbPool(): Pool {
  if (!defaultPool) {
    defaultPool = createDbPool();
  }

  return defaultPool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: readonly unknown[] = [],
): Promise<QueryResult<T>> {
  return getDbPool().query<T>(text, [...params]);
}

export const defaultDb: DbExecutor = { query };

export async function closeDbPool(): Promise<void> {
  if (!defaultPool) {
    return;
  }

  await defaultPool.end();
  defaultPool = undefined;
}

export function hasDatabaseUrl(envVar = 'DATABASE_URL'): boolean {
  return Boolean(process.env[envVar]);
}
