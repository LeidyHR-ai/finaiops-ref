import { eq } from 'drizzle-orm';
import { getDb } from '@/lib/postgres/client';
import { azureInventory } from '@/lib/postgres/schema';
import { fabricQuery } from '@/lib/fabric/pool';
import { DEFAULT_TAG_KEY_CANONICAL } from '@/lib/config/tags';
import { getFriendlyType } from './azure-types';
import type { InventoryRow } from './types';

/**
 * Milisegundos en un día. Local — `filters.ts` también exporta `DAY_MS`
 * pero `queries.ts` evita la dependencia cruzada (filters.ts es puro
 * client-safe; queries.ts es server-only).
 */
const DAY_MS = 86_400_000;

/**
 * Batch size para los IN (...) sobre Fabric. Fabric/T-SQL aguanta hasta
 * ~2100 parámetros — 500 da margen y mantiene cada query corta para
 * planning rápido. Para TI724 (~3K recursos) son ≤6 queries por page-load.
 */
const FABRIC_BATCH_SIZE = 500;

/**
 * Tag canónico de "environment" — literal `'Environment'`, decisión del
 * usuario (no canónico vía `DEFAULT_TAG_KEY_CANONICAL`). Para multi-tenant
 * futuro este también pasará a per-tenant.
 */
const ENV_TAG_KEY = 'Environment';

/**
 * Escapa un valor para interpolación literal dentro de un string SQL.
 * T-SQL: comilla simple se duplica. No prevenimos otros ataques porque los
 * ResourceIds provienen de Postgres (`azure_inventory.resource_id`) y RG
 * los normaliza — no son input de usuario. Aun así, escapamos por
 * defensa-en-profundidad.
 */
function escapeSqlString(s: string): string {
  return s.replace(/'/g, "''");
}

/**
 * Forma cruda de una fila de costo agregada desde Fabric. Los SUM(...)
 * vienen como string o number según el driver — el caller los convierte
 * con `Number(...)`.
 */
interface FabricCostRow {
  ResourceId: string;
  service_category: string | null;
  mtd_cost: number | string | null;
  prev_month_cost: number | string | null;
  tco_cost: number | string | null;
  first_billed_at: Date | string | null;
}

/**
 * Forma cruda del row de `azure_inventory` que devuelve drizzle. Tipos
 * relajados aquí porque `jsonb` viene como `unknown` y hacemos cast más
 * abajo a `Record<string, string>`.
 */
type AzureInventoryRow = typeof azureInventory.$inferSelect;

/**
 * Construye el predicado T-SQL del rango "mes actual" basado en fecha
 * actual. Usa `DATEFROMPARTS` que es ANSI-portable dentro de T-SQL.
 *
 * Devuelve fragmentos `mtdExpr` y `prevExpr` para inyectar en el `CASE
 * WHEN`. La separación permite tests futuros que mockeen `nowDate`.
 */
function buildPeriodExpressions(nowDate: Date): { mtdExpr: string; prevExpr: string } {
  const year = nowDate.getFullYear();
  const month = nowDate.getMonth() + 1;
  // Primer día del mes actual.
  const mtdStart = `DATEFROMPARTS(${year}, ${month}, 1)`;
  // Primer día del mes anterior. Date math en JS para evitar manejar
  // wrap-around (enero → diciembre del año anterior) en T-SQL.
  const prevMonthDate = new Date(year, month - 2, 1);
  const prevStart = `DATEFROMPARTS(${prevMonthDate.getFullYear()}, ${
    prevMonthDate.getMonth() + 1
  }, 1)`;
  return {
    mtdExpr: `(CASE WHEN ChargePeriodStart >= ${mtdStart} THEN EffectiveCost ELSE 0 END)`,
    prevExpr: `(CASE WHEN ChargePeriodStart >= ${prevStart} AND ChargePeriodStart < ${mtdStart} THEN EffectiveCost ELSE 0 END)`,
  };
}

/**
 * Carga el inventario completo de un tenant (default `TI724`), enriquecido
 * con costo desde silver. Esta es la fuente única del server component
 * `/inventario`.
 *
 * Algoritmo:
 *
 * 1. Lee `azure_inventory` filtrado por `tenant_id` (incluye `still_exists
 *    = false`, ver decisión "Recursos eliminados" del spec — TCO se preserva).
 * 2. Si el catálogo está vacío, retorna `[]` sin tocar Fabric.
 * 3. Particiona resourceIds en batches de `FABRIC_BATCH_SIZE` y por cada
 *    batch corre la query T-SQL agregada (MTD, mes anterior, TCO, service
 *    category). Acumula en un `Map<resourceId, FabricCostRow>`.
 * 4. Hace merge en JS: campos derivados (`typeFriendly`, `state`,
 *    `ageDays`, `appTag`, `envTag`) + valores de costo (`0` si no hay
 *    match en silver).
 * 5. Sort estable por `mtdCost DESC, tcoCost DESC` — el FinOps lead quiere
 *    los caros del mes arriba, con desempate por gasto histórico.
 *
 * Notas:
 *
 * - El JOIN ad-hoc puede ser caro (1000-3000 ids × N batches). Spec deja
 *   medición + caché de 10 min como mitigación si supera 2s.
 * - Fabric tira error 4145 si usamos `TRUE/FALSE` en CASE WHEN. Aquí no
 *   hay literales boolean, pero la decisión histórica (memoria
 *   `feedback_tsql_boolean_literals`) se respeta.
 */
export async function getInventoryRows(tenantId = 'TI724'): Promise<InventoryRow[]> {
  const db = await getDb();
  const inventoryRows = (await db
    .select()
    .from(azureInventory)
    .where(eq(azureInventory.tenantId, tenantId))) as AzureInventoryRow[];

  if (inventoryRows.length === 0) return [];

  const now = new Date();
  const { mtdExpr, prevExpr } = buildPeriodExpressions(now);

  // Agregamos costo por batch contra Fabric. Map evita búsquedas O(n²) al
  // hacer merge.
  //
  // CASE NORMALIZATION (2026-06-07): Resource Graph devuelve IDs en su case
  // original (PascalCase: `/Microsoft.Compute/virtualMachines/...`) mientras
  // que silver_focus_cost los almacena en lowercase (vienen del FOCUS export
  // de Azure CM, que normaliza). El JOIN exact-match retornaba 0 matches.
  // Fix: lowercase ambos lados. Trade-off conocido: `LOWER(ResourceId)` no
  // usa índice; si en producción se vuelve lento (>2s), agregar índice
  // computado en silver o normalizar en el sync. Memoria
  // `feedback_inventory_join_case_mismatch` (a crear) documenta el caso.
  const costMap = new Map<string, FabricCostRow>();
  for (let i = 0; i < inventoryRows.length; i += FABRIC_BATCH_SIZE) {
    const batch = inventoryRows.slice(i, i + FABRIC_BATCH_SIZE);
    const idsList = batch.map((r) => `'${escapeSqlString(r.resourceId.toLowerCase())}'`).join(', ');
    const query = `
      SELECT
        LOWER(ResourceId) AS ResourceId,
        MAX(ServiceCategory) AS service_category,
        SUM(${mtdExpr}) AS mtd_cost,
        SUM(${prevExpr}) AS prev_month_cost,
        SUM(EffectiveCost) AS tco_cost,
        MIN(ChargePeriodStart) AS first_billed_at
      FROM silver_focus_cost
      WHERE LOWER(ResourceId) IN (${idsList})
      GROUP BY LOWER(ResourceId)
    `;
    const rows = await fabricQuery<FabricCostRow>(query);
    // costMap keyed por lowercase ResourceId. La merge consulta con
    // `inv.resourceId.toLowerCase()`.
    for (const row of rows) costMap.set(row.ResourceId.toLowerCase(), row);
  }

  const nowMs = now.getTime();
  const merged: InventoryRow[] = inventoryRows.map((inv) => {
    // Lookup por lowercase — silver guarda IDs lowercased; ver bloque
    // "CASE NORMALIZATION" arriba.
    const cost = costMap.get(inv.resourceId.toLowerCase());
    const tags = (inv.tags ?? {}) as Record<string, string>;
    const appTag = tags[DEFAULT_TAG_KEY_CANONICAL]?.toString() ?? null;
    const envTag = tags[ENV_TAG_KEY]?.toString() ?? null;

    // Fecha efectiva de creación — cascada de 3 niveles:
    // 1) Resource Graph `properties.timeCreated` (VMs, Compute, SQL, etc.):
    //    fecha real.
    // 2) `MIN(ChargePeriodStart)` de silver — primera factura detectada.
    //    Aproximación buena para storage accounts, KeyVaults, Log Analytics
    //    workspaces, etc. que NO exponen timeCreated en RG pero sí generan
    //    charges.
    // 3) `azure_inventory.first_seen_at` — timestamp del sync que primero
    //    detectó el recurso. Último recurso para recursos técnicos sin charges
    //    propios (NICs, NSGs, public IPs, alert rules, action groups). El
    //    recurso probablemente sea más antiguo que esta fecha.
    // 4) `null`: en teoría no debería pasar porque `first_seen_at` es
    //    `NOT NULL DEFAULT NOW()` en el schema; queda como guard ante bugs
    //    raros de DB.
    let effectiveCreatedAt: Date | null = inv.createdAt;
    let createdAtSource: InventoryRow['createdAtSource'] = inv.createdAt ? 'resource-graph' : null;
    if (!effectiveCreatedAt && cost?.first_billed_at) {
      effectiveCreatedAt =
        cost.first_billed_at instanceof Date
          ? cost.first_billed_at
          : new Date(cost.first_billed_at);
      createdAtSource = 'billing';
    }
    if (!effectiveCreatedAt && inv.firstSeenAt) {
      // `firstSeenAt` siempre está poblado (default NOW() en el insert del sync);
      // este branch se ejecuta para NICs/NSGs/public-ips/alerts y demás recursos
      // técnicos que no aparecen en silver_focus_cost.
      effectiveCreatedAt = inv.firstSeenAt;
      createdAtSource = 'tracked-since';
    }
    const ageDays = effectiveCreatedAt
      ? Math.floor((nowMs - effectiveCreatedAt.getTime()) / DAY_MS)
      : null;
    return {
      resourceId: inv.resourceId,
      name: inv.name,
      type: inv.type,
      typeFriendly: getFriendlyType(inv.type),
      serviceCategory: cost?.service_category ?? null,
      sku: inv.sku,
      subscriptionId: inv.subscriptionId,
      subscriptionName: inv.subscriptionName,
      resourceGroup: inv.resourceGroup,
      location: inv.location,
      powerState: inv.powerState,
      provisioningState: inv.provisioningState,
      state: inv.powerState ?? inv.provisioningState ?? null,
      createdAt: effectiveCreatedAt,
      createdAtSource,
      ageDays,
      tags,
      appTag: appTag && appTag.trim() !== '' ? appTag : null,
      envTag: envTag && envTag.trim() !== '' ? envTag : null,
      mtdCost: Number(cost?.mtd_cost ?? 0) || 0,
      prevMonthCost: Number(cost?.prev_month_cost ?? 0) || 0,
      tcoCost: Number(cost?.tco_cost ?? 0) || 0,
      stillExists: inv.stillExists,
      lastSyncedAt: inv.lastSyncedAt,
    };
  });

  merged.sort((a, b) => {
    if (b.mtdCost !== a.mtdCost) return b.mtdCost - a.mtdCost;
    return b.tcoCost - a.tcoCost;
  });

  return merged;
}

/**
 * Devuelve la última fecha de sync para el tenant. Usado por el badge de
 * freshness en el header de la página.
 *
 * `null` si la tabla está vacía (primer deploy antes del primer tick del
 * Job, o tenant nuevo). La UI debe interpretar `null` como "nunca
 * sincronizado" — no como error.
 */
export async function getInventoryLastSync(tenantId = 'TI724'): Promise<Date | null> {
  const db = await getDb();
  const rows = await db
    .select({ lastSyncedAt: azureInventory.lastSyncedAt })
    .from(azureInventory)
    .where(eq(azureInventory.tenantId, tenantId));
  if (rows.length === 0) return null;
  let max = rows[0]!.lastSyncedAt.getTime();
  for (let i = 1; i < rows.length; i++) {
    const t = rows[i]!.lastSyncedAt.getTime();
    if (t > max) max = t;
  }
  return new Date(max);
}

/**
 * Estadísticas agregadas de un set de rows, usadas por el header de la
 * página ("1,247 recursos", "7 subscriptions", "hace 47 min").
 *
 * Pure — no toca DB. Tomar `rows` ya cargadas evita un round-trip extra.
 */
export function getInventoryStats(rows: InventoryRow[]): {
  total: number;
  subscriptionCount: number;
  lastSyncMinutesAgo: number | null;
} {
  const total = rows.length;
  const subscriptionCount = new Set(rows.map((r) => r.subscriptionId)).size;
  let lastSyncMinutesAgo: number | null = null;
  if (total > 0) {
    let maxMs = rows[0]!.lastSyncedAt.getTime();
    for (let i = 1; i < rows.length; i++) {
      const t = rows[i]!.lastSyncedAt.getTime();
      if (t > maxMs) maxMs = t;
    }
    lastSyncMinutesAgo = Math.floor((Date.now() - maxMs) / 60_000);
  }
  return { total, subscriptionCount, lastSyncMinutesAgo };
}
