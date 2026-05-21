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

// El access token AAD generado a partir del client secret tiene TTL ~1h. El
// driver mssql lo cachea pero NO lo refresca proactivamente; tras inactividad
// larga la próxima query falla con ELOGIN aunque pool.connected siga `true`
// (la conexión TCP está viva pero el token expiró). Recovery: descartar el
// pool y reintentar 1 vez con uno nuevo. Solo un retry — si el segundo
// también falla, el error sale visible (puede indicar SP roto, RBAC quitado,
// etc.) en lugar de loopear silenciosamente.
export async function fabricQuery<T = unknown>(query: string): Promise<T[]> {
  try {
    const p = await getFabricPool();
    const r = await p.request().query<T>(query);
    return r.recordset as T[];
  } catch (e) {
    if ((e as { code?: string })?.code !== 'ELOGIN') throw e;
    try {
      await pool?.close();
    } catch {
      /* el pool puede estar en estado inconsistente; ignoramos errores al cerrar */
    }
    pool = null;
    const p = await getFabricPool();
    const r = await p.request().query<T>(query);
    return r.recordset as T[];
  }
}
