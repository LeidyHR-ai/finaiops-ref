/**
 * Configuration for tag-based allocation conventions.
 *
 * `DEFAULT_TAG_KEY_CANONICAL` — la `tag_key` que el producto usa como default
 * para representar "aplicación" cuando el usuario no especifica uno.
 *
 * Verificado empíricamente 2026-05-16 en producción TI724: el tag canónico
 * real es `'Application_Service'` (650 rows, 18 valores distintos en daily
 * window, $12.865 USD/35d). El default histórico `'Application'` era un
 * artifact de fake-data y NO existe en los datos reales de TI724.
 *
 * Multi-tenant futuro: este valor debe pasar a ser per-tenant (DB-driven o
 * resolver por request). Mientras el producto sea single-tenant TI724, una
 * constante con override por env var alcanza. Cuando llegue el segundo
 * cliente, refactorizar a `resolveTagKeyCanonical(tenantId)`.
 *
 * `UNTAGGED_BUCKET_TAG_KEY` — el valor que el pipeline usa para identificar
 * cargos sin tag alguno. En FinAiOps, este valor vive en la columna
 * `tag_key`, NO en `tag_value`. Estructura real:
 *   { tag_key: '_untagged_', tag_value: '' }
 *
 * Históricamente el código filtraba por `tag_value === '_untagged_'`, lo
 * cual nunca matcheaba en producción y reportaba 0% untagged falsamente.
 */

export const DEFAULT_TAG_KEY_CANONICAL: string =
  process.env.TAG_KEY_CANONICAL_DEFAULT ?? 'Application_Service';

export const UNTAGGED_BUCKET_TAG_KEY = '_untagged_';
