import { existsSync, readdirSync, readFileSync } from 'fs';
import { join, resolve } from 'path';
import { closeDbPool, defaultDb, type DbExecutor } from './client';

interface MigrationFile {
  filename: string;
  version: string;
  name: string;
  sql: string;
}

export interface MigrationSummary {
  applied: string[];
  skipped: string[];
}

export function getMigrationsDir(): string {
  const fromCompiledFile = resolve(__dirname, 'migrations');
  if (existsSync(fromCompiledFile)) {
    return fromCompiledFile;
  }

  return resolve(process.cwd(), 'src/db/migrations');
}

export function readMigrationFiles(migrationsDir = getMigrationsDir()): MigrationFile[] {
  return readdirSync(migrationsDir)
    .filter((filename) => filename.endsWith('.sql'))
    .sort()
    .map((filename) => {
      const match = filename.match(/^(\d+)_(.+)\.sql$/);
      if (!match) {
        throw new Error(`Invalid migration filename: ${filename}`);
      }

      return {
        filename,
        version: match[1],
        name: match[2],
        sql: readFileSync(join(migrationsDir, filename), 'utf8'),
      };
    });
}

export async function runMigrations(db: DbExecutor = defaultDb): Promise<MigrationSummary> {
  await db.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version VARCHAR(32) PRIMARY KEY,
      name VARCHAR(200) NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);

  const applied: string[] = [];
  const skipped: string[] = [];

  for (const migration of readMigrationFiles()) {
    const existing = await db.query<{ version: string }>(
      'SELECT version FROM schema_migrations WHERE version = $1',
      [migration.version],
    );

    if ((existing.rowCount ?? 0) > 0) {
      skipped.push(migration.filename);
      continue;
    }

    await db.query('BEGIN');
    try {
      await db.query(migration.sql);
      await db.query(
        'INSERT INTO schema_migrations (version, name) VALUES ($1, $2)',
        [migration.version, migration.name],
      );
      await db.query('COMMIT');
      applied.push(migration.filename);
    } catch (error) {
      await db.query('ROLLBACK');
      throw error;
    }
  }

  return { applied, skipped };
}

async function main(): Promise<void> {
  const result = await runMigrations();
  for (const filename of result.applied) {
    console.log(`[db:migrate] applied ${filename}`);
  }
  for (const filename of result.skipped) {
    console.log(`[db:migrate] skipped ${filename}`);
  }
  if (result.applied.length === 0) {
    console.log('[db:migrate] database is up to date');
  }
}

if (require.main === module) {
  main()
    .catch((error) => {
      console.error('[db:migrate] failed');
      console.error(error);
      process.exitCode = 1;
    })
    .finally(() => {
      void closeDbPool();
    });
}
