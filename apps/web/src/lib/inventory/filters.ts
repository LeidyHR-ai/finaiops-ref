import type { InventoryFilters, InventoryRow, FreshnessLevel } from './types';

/**
 * Milisegundos en un día. Constante local para evitar `1000*60*60*24`
 * repetidos en los predicados.
 */
export const DAY_MS = 86_400_000;

/**
 * `untagged`: falta el tag canónico de aplicación (`appTag`) o el tag
 * `Environment` (`envTag`). Vacío o `null` cuenta como faltante.
 *
 * El producto encara untagged como "no podemos atribuir a una aplicación o
 * a un environment" — los dos tags son inseparables en V1.
 */
export function isUntagged(row: InventoryRow): boolean {
  const app = row.appTag?.trim() ?? '';
  const env = row.envTag?.trim() ?? '';
  return app === '' || env === '';
}

/**
 * `stoppedPaying`: máquina/recurso apagado o deallocado que sigue cobrando
 * en el mes en curso. Es el caso clásico de waste — el cliente apagó la VM
 * para "ahorrar" pero el disco/IP/NIC siguen contando.
 *
 * Heurística: power state contiene "stopped" o "deallocated" (case-insens)
 * Y `mtdCost > 0`. Costo = 0 lo descartamos: una VM apagada con $0 MTD no
 * es waste — es "limpia".
 */
export function isStoppedPaying(row: InventoryRow): boolean {
  if (row.mtdCost <= 0) return false;
  const ps = row.powerState?.toLowerCase() ?? '';
  if (!ps) return false;
  return ps.includes('stopped') || ps.includes('deallocated');
}

/**
 * `overOneYear`: recurso vivo (`stillExists`) con más de 365 días desde
 * `createdAt`. Heurística de "candidato a renovación / EOL". Recursos
 * eliminados quedan fuera — si ya no existen, el TCO es solo histórico
 * (otra columna).
 *
 * `nowMs` opcional para tests deterministas. Sin él, se toma el timestamp
 * actual del runtime.
 */
export function isOverOneYear(row: InventoryRow, nowMs?: number): boolean {
  if (!row.stillExists) return false;
  if (!row.createdAt) return false;
  const now = nowMs ?? Date.now();
  const ageMs = now - row.createdAt.getTime();
  return ageMs > 365 * DAY_MS;
}

/**
 * `newThisMonth`: recurso creado dentro del mes calendario en curso.
 *
 * Usa el primer día del mes (00:00 local) como umbral. Recurso creado el
 * día 1 a las 00:01 cuenta como nuevo del mes. `nowDate` opcional para
 * tests deterministas.
 */
export function isNewThisMonth(row: InventoryRow, nowDate?: Date): boolean {
  if (!row.createdAt) return false;
  const now = nowDate ?? new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  return row.createdAt.getTime() >= monthStart.getTime();
}

/**
 * Top-N por `mtdCost`. Devuelve un `Set<resourceId>` para lookup O(1) al
 * combinar con otros chips.
 *
 * Si hay empate exacto en el costo el orden depende del orden de entrada
 * (estable). No es un problema en producción — los costos rara vez son
 * idénticos al céntimo.
 */
export function getTopCostIds(rows: InventoryRow[], n = 10): Set<string> {
  const sorted = [...rows].sort((a, b) => b.mtdCost - a.mtdCost);
  return new Set(sorted.slice(0, n).map((r) => r.resourceId));
}

/**
 * Aplica los filtros declarativos a un conjunto de rows. Pure function.
 *
 * Orden de evaluación (todos AND):
 * 1. `subscription` exacto en `subscriptionId` (skip si null).
 * 2. `serviceCategory` exacto (skip si null).
 * 3. `search` substring case-insens sobre `name`, `resourceGroup`, `resourceId`.
 * 4. Cada chip activo. `'all'` y un array vacío equivalen a "sin chip".
 *
 * El chip `'top-cost'` necesita haber computado los topIds sobre el set
 * COMPLETO antes de aplicar los demás filtros, sino "top 10" cambiaría
 * según el filtro previo — confuso. Por eso computa una sola vez al inicio.
 */
export function applyFilters(rows: InventoryRow[], filters: InventoryFilters): InventoryRow[] {
  const activeChips = filters.chips.filter((c) => c !== 'all');
  const needsTopIds = activeChips.includes('top-cost');
  const topIds = needsTopIds ? getTopCostIds(rows, 10) : null;
  const search = filters.search.trim().toLowerCase();

  return rows.filter((row) => {
    if (filters.subscription && row.subscriptionId !== filters.subscription) return false;
    if (filters.serviceCategory && row.serviceCategory !== filters.serviceCategory) return false;

    if (search) {
      const haystack = `${row.name} ${row.resourceGroup} ${row.resourceId}`.toLowerCase();
      if (!haystack.includes(search)) return false;
    }

    for (const chip of activeChips) {
      if (chip === 'untagged' && !isUntagged(row)) return false;
      if (chip === 'stopped-paying' && !isStoppedPaying(row)) return false;
      if (chip === 'over-year' && !isOverOneYear(row)) return false;
      if (chip === 'new-this-month' && !isNewThisMonth(row)) return false;
      if (chip === 'top-cost' && !topIds!.has(row.resourceId)) return false;
    }

    return true;
  });
}

/**
 * Clasifica la frescura del último sync en niveles `fresh`/`aging`/`stale`.
 *
 * Thresholds (PRODUCT.md, "honestidad de freshness"):
 * - `fresh`: <3h (verde / neutral en UI).
 * - `aging`: <12h (amarillo — el sync se atrasó pero no es crítico).
 * - `stale`: ≥12h (rojo — el job probablemente está roto).
 *
 * `nowDate` opcional para tests.
 */
export function getFreshnessLevel(lastSync: Date, nowDate?: Date): FreshnessLevel {
  const now = nowDate ?? new Date();
  const diffMs = now.getTime() - lastSync.getTime();
  if (diffMs < 3 * 60 * 60 * 1000) return 'fresh';
  if (diffMs < 12 * 60 * 60 * 1000) return 'aging';
  return 'stale';
}
