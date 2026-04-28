import sql from 'mssql';
import { loadSecrets } from '../secrets';

let pool: sql.ConnectionPool | null = null;

export async function getFabricPool(): Promise<sql.ConnectionPool> {
  if (pool && pool.connected) return pool;
  const secrets = await loadSecrets();
  const config: sql.config = {
    server: secrets.fabric.sqlEndpoint,
    database: 'lh_focus_data',
    authentication: {
      type: 'azure-active-directory-service-principal-secret',
      options: {
        clientId: secrets.fabric.clientId,
        clientSecret: secrets.fabric.clientSecret,
        tenantId: secrets.fabric.tenantId,
      },
    },
    options: {
      encrypt: true,
      trustServerCertificate: false,
      requestTimeout: 30_000,
    },
    pool: { max: 10, min: 1, idleTimeoutMillis: 30_000 },
  };
  pool = await new sql.ConnectionPool(config).connect();
  return pool;
}

export async function closeFabricPool() {
  if (pool) {
    await pool.close();
    pool = null;
  }
}

export async function fabricQuery<T = unknown>(query: string): Promise<T[]> {
  const p = await getFabricPool();
  const r = await p.request().query<T>(query);
  return r.recordset as T[];
}
