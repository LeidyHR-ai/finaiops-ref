/**
 * Allow-list para nombres de tag-key que vamos a interpolar en SQL/columnas.
 * Único punto de verdad — antes vivía duplicado en 4 archivos.
 *
 * Acepta `-` en la entrada porque es un char válido en tag keys (ej `cost-center`),
 * pero el `sanitize()` que arma aliases SQL es más estricto y lo convierte a `_`.
 */
export const TAG_KEY_SAFE_RE = /^[A-Za-z0-9_-]+$/;

export function assertTagKeySafe(key: string): void {
  if (!TAG_KEY_SAFE_RE.test(key)) {
    throw new Error(`Unsafe tag key for SQL interpolation: ${key}`);
  }
}

/**
 * Convierte un tag-key en un identificador safe para usar como alias de columna
 * SQL (T-SQL / Fabric). Reemplaza cualquier char fuera de `[A-Za-z0-9_]` con `_`,
 * incluyendo `-` (T-SQL parsea `cost-center` como resta sin bracket-quote).
 */
export function sanitize(name: string): string {
  return name.replace(/[^A-Za-z0-9_]/g, '_');
}
