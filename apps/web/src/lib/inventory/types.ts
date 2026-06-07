/**
 * Tipos compartidos del feature Inventario (V1).
 *
 * Una `InventoryRow` representa un recurso Azure normalizado: campos crudos de
 * `azure_inventory` (Postgres, fuente Resource Graph) + campos derivados al
 * vuelo en el server component (`typeFriendly`, `state`, `ageDays`, `appTag`,
 * `envTag`) + costo provisto por LEFT JOIN con `silver_focus_cost` (Fabric).
 *
 * Para recursos eliminados (`stillExists=false`) el TCO histórico se preserva
 * — la fila se sigue mostrando con un badge, no se borra hasta el cleanup
 * (7 días sin reaparecer + 30 días sin charges nuevos).
 */
export type InventoryRow = {
  resourceId: string;
  name: string;
  type: string;
  typeFriendly: string | null;
  serviceCategory: string | null;
  sku: string | null;
  subscriptionId: string;
  subscriptionName: string;
  resourceGroup: string;
  location: string | null;
  powerState: string | null;
  provisioningState: string | null;
  state: string | null;
  createdAt: Date | null;
  ageDays: number | null;
  tags: Record<string, string>;
  appTag: string | null;
  envTag: string | null;
  mtdCost: number;
  prevMonthCost: number;
  tcoCost: number;
  stillExists: boolean;
  lastSyncedAt: Date;
};

/**
 * Identificadores de los 5 filter chips del header de la tabla.
 *
 * - `all`: no filter (resetea los chips).
 * - `untagged`: falta tag canónico de aplicación o tag `Environment`.
 * - `stopped-paying`: recurso apagado/deallocado que sigue cobrando.
 * - `over-year`: vivo y con más de 365 días desde creación.
 * - `new-this-month`: creado dentro del mes calendario actual.
 * - `top-cost`: top 10 por costo MTD (overrides paginación en la UI).
 */
export type InventoryChipId =
  | 'all'
  | 'untagged'
  | 'stopped-paying'
  | 'over-year'
  | 'new-this-month'
  | 'top-cost';

/**
 * Estado canónico de los filtros locales de la página Inventario.
 *
 * NOTA: el filtro de subscriptions NO vive acá — es global a la app vía
 * `PageControlBar` + `useGlobalFilters` (mismo que overview/explorer/trends/
 * anomalies). Esta interface cubre solo los filtros locales propios del
 * Inventario: service category, búsqueda, y los 5 chips.
 *
 * Múltiples chips combinan con lógica AND. `serviceCategory` en `null`
 * representa "todas las categorías".
 */
export interface InventoryFilters {
  serviceCategory: string | null;
  search: string;
  chips: readonly InventoryChipId[];
}

/**
 * Frescura del último sync, usada por el badge en el header de la página.
 *
 * - `fresh`: <3h (verde, neutral).
 * - `aging`: <12h (amarillo, atención).
 * - `stale`: ≥12h (rojo, datos viejos — probable falla del job).
 */
export type FreshnessLevel = 'fresh' | 'aging' | 'stale';
