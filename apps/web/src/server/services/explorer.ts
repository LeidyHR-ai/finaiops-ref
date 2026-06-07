import { fabricQuery } from '@/lib/fabric/pool';
import type { ExplorerQuery, ExplorerResult, ExplorerRow, QueryTable } from '@/lib/explorer/types';
import { findColumn, isFocusColumn } from '@/lib/explorer/focus-columns';
import { dateLit } from '@/lib/util/sql-dates';
import { quoteList } from '@/lib/util/sql-strings';
import { assertTagKeySafe } from '@/lib/tag-quality/tag-key-safe';

const ALLOWED_METRICS = new Set<string>(['EffectiveCost', 'BilledCost']);

const ROW_CAP = 10000;

function bucketExpr(rawCol: string, granularity: 'day' | 'week' | 'month'): string {
  if (granularity === 'week') return `DATETRUNC(week, ${rawCol})`;
  if (granularity === 'month') return `DATETRUNC(month, ${rawCol})`;
  return rawCol; // day → raw
}

const METRIC_MAP: Record<string, string> = {
  EffectiveCost: 'effective_cost',
  BilledCost: 'billed_cost',
};

// ─── Daily Gold mappings ────────────────────────────────────────────────────

export const GOLD_DAILY_COL: Record<string, string> = {
  SubAccountId: 'sub_account_id',
  ServiceName: 'service_name',
  ServiceCategory: 'service_category',
  RegionId: 'region_id',
  ChargeCategory: 'charge_category',
  BillingCurrency: 'billing_currency',
};

// ─── Monthly Gold mappings ───────────────────────────────────────────────────

const MONTHLY_GOLD_COL: Record<string, string> = {
  SubAccountId: 'sub_account_id',
  ServiceName: 'service_name',
  ServiceCategory: 'service_category',
  ChargeCategory: 'charge_category',
  BillingCurrency: 'billing_currency',
};

// ─── Routing helpers ─────────────────────────────────────────────────────────

function rangeDays(from: Date, to: Date): number {
  return Math.floor((to.getTime() - from.getTime()) / 86_400_000);
}

function canServeFromDailyGold(q: ExplorerQuery): boolean {
  if (q.granularity === 'month') return false;
  if (rangeDays(q.from, q.to) > 90) return false;
  const usedColumns = [q.groupBy, ...q.filters.map((f) => f.column)].filter(
    (c): c is string => c !== null,
  );
  return usedColumns.every((c) => c in GOLD_DAILY_COL);
}

function usesTagDimensions(q: ExplorerQuery): boolean {
  const cols = [q.groupBy, ...q.filters.map((f) => f.column)].filter(
    (c): c is string => c !== null,
  );
  return cols.some((c) => c === 'tag_key' || c === 'tag_value');
}

// Cols disponibles cuando ruteamos a monthly_spend_by_tag / daily_spend_by_tag.
// Las tag tables están agregadas por (período, sub_account_id, billing_currency,
// tag_key, tag_value) — esas son las dims nativas. SubAccountName se enriquece
// vía LEFT JOIN con silver (1:1 con sub_account_id, sin riesgo de explosion).
// Combinar con ServiceName / RegionId / ResourceType / etc. requiere camino B
// completo (JOIN charge-level — STATE.md P3 pendiente).
//
// Mapeo PascalCase del Explorer → ref SQL final (tabla + col). El alias `t`
// se aplica condicionalmente en buildTagSql cuando hay JOIN.
const TAG_TABLE_COL: Record<string, string> = {
  tag_key: 'tag_key',
  tag_value: 'tag_value',
  SubAccountId: 'sub_account_id',
  BillingCurrency: 'billing_currency',
  // SubAccountName se resuelve via JOIN con silver (la tabla agregada
  // no la tiene, sólo tiene el ID).
  SubAccountName: 'sa.SubAccountName',
};

// Dim que vive en la subquery aliased `sa`, NO en la tag table.
// Cuando aparece en filter/groupBy, buildTagSql agrega un LEFT JOIN.
const TAG_QUERY_JOIN_COLS = new Set(['SubAccountName']);

function needsSilverJoin(q: ExplorerQuery): boolean {
  const cols = [q.groupBy, ...q.filters.map((f) => f.column)].filter(
    (c): c is string => c !== null,
  );
  return cols.some((c) => TAG_QUERY_JOIN_COLS.has(c));
}

// Camino B (2026-05-18): cuando hay tag dims mezcladas con dims no-tag, la
// query NO puede ir a las tag tables (que no tienen ServiceName, RegionId,
// x_ResourceGroupName, etc.). En su lugar la rutamos a silver_focus_cost
// usando JSON_VALUE(Tags_json, '$.<key>'). La col Tags_json fue deployada
// en silver el 2026-05-18 (pipeline ~/FOCUS/, commit 9608a96).
//
// Requisito: para extraer un tag específico desde Tags_json necesitamos saber
// QUÉ key extraer. Eso solo es posible cuando hay un filter tag_key con UN
// valor específico. Sin esto, no podemos armar el JSON path.
function canServeFromSilverWithJson(q: ExplorerQuery): boolean {
  if (!usesTagDimensions(q)) return false;
  const tagKeyFilter = q.filters.find((f) => f.column === 'tag_key');
  // Camino B requiere un tag_key específico (exactamente 1 valor) para saber
  // qué JSON path extraer. Esto aplica a CUALQUIER combinación tag + non-tag:
  // filter+groupBy tag_value, groupBy=tag_key, etc. Si el usuario eligió
  // múltiples tag_keys, no podemos colapsarlo a un solo JSON path —
  // requeriría OPENJSON cross-apply (fuera de scope MVP).
  if (!tagKeyFilter || tagKeyFilter.values.length !== 1) return false;
  // tag_key='_untagged_' + filter tag_value es incoherente: las filas untagged
  // (Tags_json IS NULL/'{}') no tienen tag_value. Rechazar explícitamente para
  // no aplicar un filtro silenciosamente ignorado.
  if (tagKeyFilter.values[0] === '_untagged_') {
    const tagValueFilter = q.filters.find((f) => f.column === 'tag_value');
    if (tagValueFilter) return false;
  }
  return true;
}

// Validate that a tag key is safe to embed in a JSON path / SQL literal.
// TI724 keys son alfanuméricos + underscore (Application_Service, Project,
// Client, etc.). Si llegara algo con comillas, espacios o caracteres SQL-meta,
// rechazamos antes de generar SQL. Allow-list compartido en
// `@/lib/tag-quality/tag-key-safe` (`assertTagKeySafe`).
function safeJsonPath(key: string): string {
  assertTagKeySafe(key);
  return `'$.${key}'`;
}

// Caso puro tag: todos los cols (groupBy + filters) están en TAG_TABLE_COL.
// → tag tables (más eficientes que silver para queries tag-only).
function canServeFromTagTables(q: ExplorerQuery): boolean {
  const cols = [q.groupBy, ...q.filters.map((f) => f.column)].filter(
    (c): c is string => c !== null,
  );
  return cols.every((c) => c in TAG_TABLE_COL);
}

function canServeMonthlyGold(q: ExplorerQuery): boolean {
  if (q.granularity !== 'month') return false;
  if (usesTagDimensions(q)) return false;
  const used = [q.groupBy, ...q.filters.map((f) => f.column)].filter(
    (c): c is string => c !== null,
  );
  return used.every((c) => c in MONTHLY_GOLD_COL);
}

// ─── SQL builders ─────────────────────────────────────────────────────────────

function buildDailyGoldSql(q: ExplorerQuery): string {
  const metric = METRIC_MAP[q.metric];
  const groupCol = q.groupBy ? GOLD_DAILY_COL[q.groupBy] : 'NULL';
  const where: string[] = [
    `charge_period_start >= '${dateLit(q.from)}'`,
    `charge_period_start <= '${dateLit(q.to)}'`,
  ];
  for (const f of q.filters) {
    const col = GOLD_DAILY_COL[f.column];
    where.push(`${col} IN (${quoteList(f.values)})`);
  }
  const groupClause = q.groupBy ? `, ${groupCol}` : '';
  return `
    SELECT TOP ${ROW_CAP} ${bucketExpr('charge_period_start', q.granularity)} AS period,
           ${groupCol} AS category,
           SUM(${metric}) AS total
    FROM daily_spend_fact
    WHERE ${where.join(' AND ')}
    GROUP BY ${bucketExpr('charge_period_start', q.granularity)}${groupClause}
    ORDER BY ${bucketExpr('charge_period_start', q.granularity)}
  `;
}

function buildMonthlyGoldSql(q: ExplorerQuery): string {
  const groupCol = q.groupBy ? MONTHLY_GOLD_COL[q.groupBy] : 'NULL';
  const metric = METRIC_MAP[q.metric];
  const where: string[] = [
    `billing_month >= '${dateLit(q.from)}'`,
    `billing_month <= '${dateLit(q.to)}'`,
  ];
  for (const f of q.filters) {
    where.push(`${MONTHLY_GOLD_COL[f.column]} IN (${quoteList(f.values)})`);
  }
  const groupClause = q.groupBy ? `, ${groupCol}` : '';
  return `
    SELECT TOP ${ROW_CAP} billing_month AS period,
           ${groupCol} AS category,
           SUM(${metric}) AS total
    FROM monthly_spend_fact
    WHERE ${where.join(' AND ')}
    GROUP BY billing_month${groupClause}
    ORDER BY billing_month
  `;
}

/**
 * Query contra las tablas tag-aware (`monthly_spend_by_tag` o
 * `daily_spend_by_tag`). El groupBy puede ser:
 *   - 'tag_key'   → categoría = tag_key (ej: "Application_Service", "Project")
 *   - 'tag_value' → categoría = tag_value (ej: "AI-Testing", "Sentinel")
 *   - null        → sin breakdown (total agregado por período)
 *
 * Los filters pueden ser sobre `tag_key`, `tag_value`, o ambos (cualquier
 * combinación), más opcionalmente otros campos de la tabla
 * (sub_account_id, billing_currency).
 *
 * Para combinaciones útiles ver el comentario en focus-columns.ts §tags.
 */
function buildTagSql(
  q: ExplorerQuery,
  table: 'monthly_spend_by_tag' | 'daily_spend_by_tag',
): string {
  // Pre-condición: canServeFromTagTables(q) === true (todas las cols están en
  // TAG_TABLE_COL). El routing en runExplorerQuery garantiza eso.
  // Si alguna col necesita silver (ej: SubAccountName, que la tag table no
  // tiene), agregamos LEFT JOIN con un sub-select de silver. Window últimos
  // 90 días + MAX(name) GROUP BY id = 1 fila por subscription, sin explosion
  // y con cobertura de cualquier sub que haya facturado recientemente.
  const useJoin = needsSilverJoin(q);
  const t = useJoin ? 't.' : ''; // prefijo de cols de tag table cuando hay JOIN

  const metric = METRIC_MAP[q.metric];
  const dateCol = table === 'daily_spend_by_tag' ? 'charge_period_start' : 'billing_month';
  const dateRef = `${t}${dateCol}`;

  // resolveCol: convierte logical col del Explorer → ref SQL final.
  // Para cols de tag table: agrega prefijo t. si hay JOIN.
  // Para cols joined (sa.SubAccountName): ya viene con su alias en TAG_TABLE_COL.
  const resolveCol = (logical: string): string => {
    // canServeFromTagTables (gate del routing) garantizó que logical está en TAG_TABLE_COL.
    const mapped = TAG_TABLE_COL[logical]!;
    if (mapped.startsWith('sa.')) return mapped;
    return `${t}${mapped}`;
  };

  // Para groupBy sobre dims tag (tag_key / tag_value), reemplazar el bucket
  // sentinel "_untagged_" por la etiqueta "(untagged)" visible al usuario.
  // La fila untagged real tiene tag_key='_untagged_' y tag_value='' — ambas
  // se muestran feas (un blank o un guión bajo) en charts/tablas. Wrap con
  // CASE solo cuando tiene sentido (groupBy es tag_key o tag_value).
  // Para SubAccountName: COALESCE con sub_account_id para no perder filas
  // cuyo nombre no se haya resuelto en silver (sub histórica sin facturación
  // reciente en el window del LEFT JOIN).
  const resolveGroupBy = (logical: string): string => {
    if (logical === 'tag_key' || logical === 'tag_value') {
      return `CASE WHEN ${t}tag_key = '_untagged_' THEN '(untagged)' ELSE ${resolveCol(logical)} END`;
    }
    if (logical === 'SubAccountName') {
      return `COALESCE(sa.sub_account_name, ${t}sub_account_id)`;
    }
    return resolveCol(logical);
  };

  const groupCol = q.groupBy ? resolveGroupBy(q.groupBy) : 'NULL';
  const where: string[] = [
    `${dateRef} >= '${dateLit(q.from)}'`,
    `${dateRef} <= '${dateLit(q.to)}'`,
  ];
  for (const f of q.filters) {
    where.push(`${resolveCol(f.column)} IN (${quoteList(f.values)})`);
  }
  const groupClause = q.groupBy ? `, ${groupCol}` : '';

  // LEFT JOIN contra dim_sub_account (gold table, refresh diario, ~50 filas)
  // para resolver sub_account_id → sub_account_name. Antes era un subquery
  // MAX(name) GROUP BY sobre silver_focus_cost que escaneaba la tabla entera
  // — Codex round 3 detectó riesgo de timeout 30s. Deployed por sesión
  // paralela ~/FOCUS/ commits 0ecfba0 + f7a1c79 (2026-05-18).
  // COALESCE con sub_account_id en resolveGroupBy mantiene un fallback si
  // por algún motivo la sub no aparece en la dim (edge case raro).
  const fromClause = useJoin
    ? `${table} t LEFT JOIN dim_sub_account sa ON sa.sub_account_id = t.sub_account_id`
    : table;

  return `
    SELECT TOP ${ROW_CAP} ${bucketExpr(dateRef, q.granularity)} AS period,
           ${groupCol} AS category,
           SUM(${t}${metric}) AS total
    FROM ${fromClause}
    WHERE ${where.join(' AND ')}
    GROUP BY ${bucketExpr(dateRef, q.granularity)}${groupClause}
    ORDER BY ${bucketExpr(dateRef, q.granularity)}
  `;
}

function buildSilverSql(q: ExplorerQuery): string {
  const groupCol = q.groupBy ?? 'NULL';
  const where: string[] = [
    `ChargePeriodStart >= '${dateLit(q.from)}'`,
    `ChargePeriodStart <= '${dateLit(q.to)}'`,
  ];
  for (const f of q.filters) where.push(`${f.column} IN (${quoteList(f.values)})`);
  const groupClause = q.groupBy ? `, ${groupCol}` : '';
  return `
    SELECT TOP ${ROW_CAP} ${bucketExpr('ChargePeriodStart', q.granularity)} AS period,
           ${groupCol} AS category,
           SUM(${q.metric}) AS total
    FROM silver_focus_cost
    WHERE ${where.join(' AND ')}
    GROUP BY ${bucketExpr('ChargePeriodStart', q.granularity)}${groupClause}
    ORDER BY ${bucketExpr('ChargePeriodStart', q.granularity)}
  `;
}

/**
 * Camino B — query a silver_focus_cost usando JSON_VALUE(Tags_json, ...) para
 * filtros/groupBy sobre tags, combinables con cualquier col de silver.
 *
 * Pre-condición: canServeFromSilverWithJson(q) === true. Eso garantiza que
 * exista un filter tag_key con UN valor específico (el JSON path key).
 */
// El bucket sentinel '_untagged_' representa "recursos sin NINGÚN tag" en las
// tag tables (`monthly_spend_by_tag`, `daily_spend_by_tag`). En silver no es
// una key real dentro de Tags_json — son filas donde la col entera está
// vacía o nula. Predicate para detectarlas desde silver.
const UNTAGGED_PREDICATE = "(Tags_json IS NULL OR Tags_json = '{}' OR Tags_json = 'null')";

function buildSilverSqlWithJson(q: ExplorerQuery): string {
  const tagKeyFilter = q.filters.find((f) => f.column === 'tag_key');
  const tagValueFilter = q.filters.find((f) => f.column === 'tag_value');
  const nonTagFilters = q.filters.filter((f) => f.column !== 'tag_key' && f.column !== 'tag_value');
  // canServeFromSilverWithJson garantiza tagKeyFilter con 1 valor.
  const tagKey = tagKeyFilter!.values[0]!;
  const isUntagged = tagKey === '_untagged_';
  const jsonPath = isUntagged ? null : safeJsonPath(tagKey);
  const jsonValueExpr = jsonPath ? `JSON_VALUE(Tags_json, ${jsonPath})` : null;

  let groupCol: string;
  if (q.groupBy === 'tag_value') {
    if (isUntagged) {
      // Todos los rows que pasan el WHERE son untagged → categoría única.
      groupCol = `'(untagged)'`;
    } else {
      // El bucket _untagged_ NO aparece en Tags_json (recursos sin esa key
      // salen como NULL en JSON_VALUE). Lo mostramos como "(untagged)" para
      // consistencia visual con buildTagSql.
      groupCol = `COALESCE(${jsonValueExpr}, '(untagged)')`;
    }
  } else if (q.groupBy === 'tag_key') {
    // Todas las filas del resultado tienen esa key (o son untagged).
    groupCol = isUntagged ? `'(untagged)'` : `'${tagKey}'`;
  } else if (q.groupBy) {
    groupCol = q.groupBy;
  } else {
    groupCol = 'NULL';
  }

  const where: string[] = [
    `ChargePeriodStart >= '${dateLit(q.from)}'`,
    `ChargePeriodStart <= '${dateLit(q.to)}'`,
  ];
  if (isUntagged) {
    // Filter tag_value es semánticamente vacío para untagged (no hay values
    // dentro del bucket — las filas son recursos sin tag). Lo ignoramos
    // intencionalmente con un comentario en SQL para ayudar al debug.
    where.push(UNTAGGED_PREDICATE);
  } else if (jsonValueExpr) {
    if (tagValueFilter && tagValueFilter.values.length > 0) {
      where.push(`${jsonValueExpr} IN (${quoteList(tagValueFilter.values)})`);
    } else {
      where.push(`${jsonValueExpr} IS NOT NULL`);
    }
  }
  for (const f of nonTagFilters) {
    where.push(`${f.column} IN (${quoteList(f.values)})`);
  }
  const groupClause = q.groupBy ? `, ${groupCol}` : '';
  return `
    SELECT TOP ${ROW_CAP} ${bucketExpr('ChargePeriodStart', q.granularity)} AS period,
           ${groupCol} AS category,
           SUM(${q.metric}) AS total
    FROM silver_focus_cost
    WHERE ${where.join(' AND ')}
    GROUP BY ${bucketExpr('ChargePeriodStart', q.granularity)}${groupClause}
    ORDER BY ${bucketExpr('ChargePeriodStart', q.granularity)}
  `;
}

// ─── Public API ───────────────────────────────────────────────────────────────

export async function runExplorerQuery(q: ExplorerQuery): Promise<ExplorerResult> {
  // Validate all referenced columns are in FOCUS 1.0r2
  for (const c of [q.groupBy, ...q.filters.map((f) => f.column)].filter(
    (c): c is string => c !== null,
  )) {
    if (!isFocusColumn(c)) {
      throw new Error(`Column "${c}" is not in FOCUS 1.0r2`);
    }
    const col = findColumn(c);
    if (col?.monthlyOnly && q.granularity !== 'month') {
      throw new Error(`Column "${c}" only works at monthly granularity`);
    }
  }

  // Validate metric is in the whitelist
  if (!ALLOWED_METRICS.has(q.metric)) {
    throw new Error(`Metric "${q.metric}" is not allowed in v1`);
  }

  // Route to the appropriate table
  let sql: string;
  let tableUsed: QueryTable;

  if (usesTagDimensions(q)) {
    // Validación temprana: tag_key='_untagged_' + filter tag_value es
    // incoherente sin importar la ruta. Si llega a buildTagSql (camino A
    // tag-only) genera silenciosamente 0 filas; si llega a Camino B también
    // se rechaza. Rechazo antes del routing para mensaje único.
    const tagKeyFilter = q.filters.find((f) => f.column === 'tag_key');
    const tagValueFilter = q.filters.find((f) => f.column === 'tag_value');
    if (
      tagKeyFilter &&
      tagKeyFilter.values.length === 1 &&
      tagKeyFilter.values[0] === '_untagged_' &&
      tagValueFilter
    ) {
      throw new Error(
        `Cuando filtrás por "sin tag" (Tag — Dimensión = _untagged_), el filtro Tag — Valor no aplica (los recursos sin tag no tienen valor). Quitá el filtro Tag — Valor.`,
      );
    }
    if (canServeFromTagTables(q)) {
      // Caso puro tag (todas las cols disponibles en tag tables) → ruta
      // eficiente vía monthly_spend_by_tag / daily_spend_by_tag.
      if (q.granularity === 'month') {
        sql = buildTagSql(q, 'monthly_spend_by_tag');
        tableUsed = 'monthly_spend_by_tag';
      } else {
        sql = buildTagSql(q, 'daily_spend_by_tag');
        tableUsed = 'daily_spend_by_tag';
      }
    } else if (canServeFromSilverWithJson(q)) {
      // Camino B (2026-05-18) — tag mezclado con dims no-tag → silver con
      // JSON_VALUE(Tags_json, '$.<tag_key>'). Requiere tag_key específico.
      sql = buildSilverSqlWithJson(q);
      tableUsed = 'silver_focus_cost';
    } else {
      // Distinguir el caso de error para guiar al usuario.
      const tagKeyFilter = q.filters.find((f) => f.column === 'tag_key');
      const tagValueFilter = q.filters.find((f) => f.column === 'tag_value');
      if (
        tagKeyFilter &&
        tagKeyFilter.values.length === 1 &&
        tagKeyFilter.values[0] === '_untagged_' &&
        tagValueFilter
      ) {
        throw new Error(
          `Cuando filtrás por "sin tag" (Tag — Dimensión = _untagged_), el filtro Tag — Valor no aplica (los recursos sin tag no tienen valor). Quitá el filtro Tag — Valor.`,
        );
      }
      throw new Error(
        `Para combinar tags con otras dimensiones (ServiceName, RegionId, x_ResourceGroupName, etc.), agregá un filtro de "Tag — Dimensión" con UN solo valor (ej: Application_Service). Eso le dice al Explorer qué tag extraer del recurso.`,
      );
    }
  } else if (canServeMonthlyGold(q)) {
    sql = buildMonthlyGoldSql(q);
    tableUsed = 'monthly_spend_fact';
  } else if (canServeFromDailyGold(q)) {
    sql = buildDailyGoldSql(q);
    tableUsed = 'daily_spend_fact';
  } else {
    sql = buildSilverSql(q);
    tableUsed = 'silver_focus_cost';
  }

  const rows = await fabricQuery<{ period: Date; category: string | null; total: number }>(sql);
  const normalized: ExplorerRow[] = rows.map((r) => ({
    period: new Date(r.period).toISOString().slice(0, 10),
    category: r.category ?? null,
    total: Number(r.total),
  }));
  const categories = Array.from(
    new Set(normalized.map((r) => r.category).filter((c): c is string => c !== null)),
  );
  const truncated = rows.length >= ROW_CAP;
  return { rows: normalized, categories, tableUsed, truncated };
}

export function pivotForChart(
  rows: ExplorerRow[],
  categories: string[],
): Array<Record<string, unknown>> {
  const allowed = new Set(categories);
  const byPeriod = new Map<string, Record<string, unknown>>();
  for (const r of rows) {
    if (!byPeriod.has(r.period)) {
      const init: Record<string, unknown> = { period: r.period };
      for (const c of categories) init[c] = 0;
      byPeriod.set(r.period, init);
    }
    const entry = byPeriod.get(r.period)!;
    if (r.category !== null && allowed.has(r.category)) {
      entry[r.category] = Number(entry[r.category] ?? 0) + r.total;
    }
  }
  return Array.from(byPeriod.values()).sort((a, b) =>
    String(a.period).localeCompare(String(b.period)),
  );
}

export function pivotForTable(
  rows: ExplorerRow[],
  categories: string[],
): Array<Record<string, unknown>> {
  if (categories.length === 0) {
    const byPeriod = new Map<string, number>();
    for (const r of rows) byPeriod.set(r.period, (byPeriod.get(r.period) ?? 0) + r.total);
    return Array.from(byPeriod.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([period, Total]) => ({ period, Total }));
  }
  const chart = pivotForChart(rows, categories);
  return chart.map((row) => {
    const Total = categories.reduce((sum, c) => sum + Number(row[c] ?? 0), 0);
    return { ...row, Total };
  });
}

export function capTopCategories(
  rows: ExplorerRow[],
  categories: string[],
  topN: number,
): { rows: ExplorerRow[]; categories: string[] } {
  if (categories.length <= topN) return { rows, categories };
  const totals = new Map<string, number>();
  for (const r of rows) {
    if (r.category === null) continue;
    totals.set(r.category, (totals.get(r.category) ?? 0) + r.total);
  }
  const top = [...totals.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, topN)
    .map(([c]) => c);
  const topSet = new Set(top);
  const nextRows: ExplorerRow[] = [];
  const otrosByPeriod = new Map<string, number>();
  for (const r of rows) {
    if (r.category === null || topSet.has(r.category)) {
      nextRows.push(r);
    } else {
      otrosByPeriod.set(r.period, (otrosByPeriod.get(r.period) ?? 0) + r.total);
    }
  }
  // Label "Otras categorías" — NO "Otros" — porque Azure FOCUS tiene su
  // propio ServiceCategory='Other'. Si nuestro bucket se llama "Otros",
  // el chart muestra los dos lado a lado en la leyenda y confunde.
  for (const [period, total] of otrosByPeriod) {
    nextRows.push({ period, category: 'Otras categorías', total });
  }
  return { rows: nextRows, categories: [...top, 'Otras categorías'] };
}
