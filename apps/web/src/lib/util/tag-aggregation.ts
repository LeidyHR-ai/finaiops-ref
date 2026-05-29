/**
 * Sumariza filas (tag_key, tag_value, total_cost, resource_count) agrupando por
 * la combinación (tag_key, tag_value). Útil cuando la fuente entrega múltiples
 * registros por tag (p. ej. partición por mes/sub) y queremos colapsarlos.
 *
 * El shape de entrada/salida es estructural a propósito — el util no depende
 * de tipos de dominio del service layer, así puede consumirse desde cualquier
 * pipeline que respete la forma.
 */
export interface TagAggregationRow {
  tag_key: string;
  tag_value: string;
  total_cost: number;
  resource_count: number;
}

export function aggregateByTag(rows: TagAggregationRow[]): TagAggregationRow[] {
  const totals = new Map<string, TagAggregationRow>();
  for (const row of rows) {
    // Composite key con NUL separator (no aparece en tags) para distinguir
    // sentinel `_untagged_` de tag_values legítimos vacíos.
    const mapKey = `${row.tag_key} ${row.tag_value}`;
    const current = totals.get(mapKey) ?? {
      tag_key: row.tag_key,
      tag_value: row.tag_value,
      total_cost: 0,
      resource_count: 0,
    };
    current.total_cost += Number(row.total_cost);
    current.resource_count += Number(row.resource_count);
    totals.set(mapKey, current);
  }
  return Array.from(totals.values());
}
