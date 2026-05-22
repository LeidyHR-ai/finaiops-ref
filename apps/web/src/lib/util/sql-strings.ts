/** Escape single quotes for safe inlining inside a SQL string literal. Caller is responsible for wrapping in quotes. */
export function escapeSqlString(s: string): string {
  return s.replace(/'/g, "''");
}

/** Quote and comma-join a list of strings for use in a SQL `IN (...)` clause. Escapes single quotes. */
export function quoteList(values: string[]): string {
  return values.map((s) => `'${escapeSqlString(s)}'`).join(',');
}
