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

/**
 * Códigos de error transient — los que se observa que el driver mssql lanza
 * cuando el pool está en estado inconsistente tras idle largo y todavía no
 * llegó a probar credenciales. El retry recrea el pool y reintenta 1 vez.
 *
 * Histórico:
 * - ELOGIN: token AAD expirado tras ~1h idle (commit ab67659, 2026-05-21).
 *   El driver intentó re-login con token caducado → Fabric rechazó.
 * - aborted: la primera query tras ~10h+ idle. mssql reconecta + auth +
 *   ejecuta y supera el `requestTimeout: 30_000` → AbortSignal corta
 *   la request antes de devolver. Detectado vía logs prod
 *   (digest 4034533381, 4 ocurrencias 26-28 mayo entre 12-13 UTC =
 *   hora apertura Colombia tras orchestrator 10:00 UTC).
 * - ETIMEOUT / ECONNRESET / ECONNCLOSED / EPIPE: patrón defensivo para
 *   otros errores de red transient que podrían aparecer con el mismo
 *   shape.
 */
const TRANSIENT_ERROR_CODES = new Set(['ELOGIN', 'ETIMEOUT', 'ECONNRESET', 'ECONNCLOSED', 'EPIPE']);

function isTransientPoolError(e: unknown): boolean {
  const err = e as { code?: string; message?: string };
  if (TRANSIENT_ERROR_CODES.has(err.code ?? '')) return true;
  // Algunos errores `aborted` llegan sin `code` estructurado (vienen de
  // AbortController en la capa fetch/stream del driver). Match por mensaje
  // como fallback.
  return /\baborted\b/i.test(err.message ?? '');
}

/**
 * fabricQuery con retry-on-transient: tras idle largo el pool puede estar
 * en estado inconsistente y la primera query falla. Recovery: descartar el
 * pool y reintentar 1 vez con uno nuevo. Solo un retry — si el segundo
 * también falla, el error sale visible (puede indicar SP roto, RBAC quitado,
 * secret rotado mal, network real-down, etc.) en lugar de loopear
 * silenciosamente.
 */
export async function fabricQuery<T = unknown>(query: string): Promise<T[]> {
  try {
    const p = await getFabricPool();
    const r = await p.request().query<T>(query);
    return r.recordset as T[];
  } catch (e) {
    if (!isTransientPoolError(e)) throw e;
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
