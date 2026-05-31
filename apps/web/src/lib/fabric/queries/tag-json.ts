// Helpers para componer expresiones SQL contra silver_focus_cost.Tags_json.
// El guard de tag_key es idéntico a apps/web/src/lib/fabric/queries/tags.ts:safeJsonPath
// — los keys reales son alfanuméricos + underscore + guion.

const TAG_KEY_SAFE_RE = /^[A-Za-z0-9_-]+$/;

export function jsonPathForKey(key: string): string {
  if (!TAG_KEY_SAFE_RE.test(key)) {
    throw new Error(
      `Tag key "${key}" contiene caracteres no soportados (solo letras, números, guiones bajos y guiones medios).`,
    );
  }
  return `'$.${key}'`;
}

export function jsonValueExpr(key: string, alias = 's'): string {
  return `JSON_VALUE(${alias}.Tags_json, ${jsonPathForKey(key)})`;
}

export function isKeyPresentNonEmptyExpr(key: string, alias = 's'): string {
  const val = jsonValueExpr(key, alias);
  return `(${val} IS NOT NULL AND ${val} <> '')`;
}
