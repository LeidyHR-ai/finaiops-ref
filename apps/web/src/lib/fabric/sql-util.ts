export function dateLit(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function quoteList(values: string[]): string {
  return values.map((s) => `'${s.replace(/'/g, "''")}'`).join(',');
}
