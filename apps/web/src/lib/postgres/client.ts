import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';

let pool: Pool | null = null;
let dbInstance: ReturnType<typeof drizzle<typeof schema>> | null = null;

export async function getDb() {
  if (dbInstance) return dbInstance;
  const { loadSecrets } = await import('../secrets');
  const secrets = await loadSecrets();
  pool = new Pool({
    connectionString: secrets.postgres,
    max: 20,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  });
  dbInstance = drizzle(pool, { schema });
  return dbInstance;
}

export async function closeDb() {
  if (pool) {
    await pool.end();
    pool = null;
    dbInstance = null;
  }
}
