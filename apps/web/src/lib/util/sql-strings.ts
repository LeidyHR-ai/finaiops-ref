/** Quote and comma-join a list of strings for use in a SQL `IN (...)` clause. Escapes single quotes. */
export function quoteList(values: string[]): string {
  return values.map((s) => `'${s.replace(/'/g, "''")}'`).join(',');
}
