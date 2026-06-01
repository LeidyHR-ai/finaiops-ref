// Helpers para componer expresiones SQL contra silver_focus_cost.Tags_json.
// El guard de tag_key vive en `@/lib/tag-quality/tag-key-safe` (único allow-list
// para nombres de keys que vamos a interpolar en SQL).

import { assertTagKeySafe } from '@/lib/tag-quality/tag-key-safe';

export function jsonPathForKey(key: string): string {
  assertTagKeySafe(key);
  return `'$.${key}'`;
}

export function jsonValueExpr(key: string, alias = 's'): string {
  return `JSON_VALUE(${alias}.Tags_json, ${jsonPathForKey(key)})`;
}

export function isKeyPresentNonEmptyExpr(key: string, alias = 's'): string {
  const val = jsonValueExpr(key, alias);
  return `(${val} IS NOT NULL AND ${val} <> '')`;
}
