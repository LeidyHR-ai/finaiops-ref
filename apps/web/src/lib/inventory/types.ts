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
  /**
   * Origen de `createdAt`:
   * - `'resource-graph'`: Resource Graph `properties.timeCreated` (fecha real).
   * - `'billing'`: fallback a `MIN(ChargePeriodStart)` de silver_focus_cost
   *   cuando RG no expone la fecha (storage accounts, KeyVaults, Log Analytics
   *   workspaces, etc.). Aproximación: primer día que el recurso aparece en
   *   billing.
   * - `'tracked-since'`: último fallback a `azure_inventory.first_seen_at`
   *   (timestamp del sync que primero detectó el recurso) para recursos que
   *   ni Resource Graph ni billing pueden datar — NICs, NSGs, public IPs,
   *   alert rules, action groups y demás recursos técnicos que no generan
   *   charges propios. El recurso probablemente sea más antiguo que esta
   *   fecha; solo indica desde cuándo lo estamos rastreando.
   * - `null`: sin fecha disponible. En la práctica no debería ocurrir porque
   *   `first_seen_at` tiene `NOT NULL DEFAULT NOW()` en el schema; queda como
   *   guard defensivo ante bugs raros de DB.
   *
   * La UI muestra un asterisco + tooltip diferenciado cuando source es
   * `'billing'` o `'tracked-since'` para honestidad de datos (PRODUCT.md
   * principio 3). Sin asterisco cuando source es `'resource-graph'`.
   */
  createdAtSource: 'resource-graph' | 'billing' | 'tracked-since' | null;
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
