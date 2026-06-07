import { fabricQuery } from '@/lib/fabric/pool';
import { isFakeMode } from '@/lib/data/source';
import { fakeDailySpend } from '@/lib/data/fake-data';
import type { GlobalFilters } from '@/lib/filters/global';
import { dateLit, daysAgoInTenantTz } from '@/lib/util/sql-dates';
import { quoteList } from '@/lib/util/sql-strings';

export type Granularity = 'day' | 'week' | 'month';
export type StackBy =
  | 'service_category'
  | 'service_name'
  | 'sub_account_name'
  | 'region'
  | 'charge_category';

export interface TrendRow {
  period: string;
  [category: string]: string | number;
}

interface RawTrendRow {
  period: string | Date;
  category: string | null;
  total: number;
}

function pivotToStacked(
  rows: Array<{ period: string; category: string; total: number }>,
): TrendRow[] {
  const map = new Map<string, TrendRow>();
  for (const r of rows) {
    if (!map.has(r.period)) map.set(r.period, { period: r.period });
    const entry = map.get(r.period)!;
    entry[r.category] = (Number(entry[r.category] ?? 0) + Number(r.total)) as number;
  }
  return Array.from(map.values()).sort((a, b) => String(a.period).localeCompare(String(b.period)));
}

// Trunca a topN categorías por costo TOTAL y agrupa el resto en "Otras categorías".
// Antes truncábamos a 8 por orden de aparición temporal y nunca sumábamos el
// resto → el chart, que renderiza solo las series listadas en `categories`,
// perdía el costo de la cola y los totales diarios cambiaban según `stackBy`
// (Service Name 50+ cats → totales ~½ vs Region 5 cats → totales fieles).
//
// Label "Otras categorías" (no "Otros") porque Azure FOCUS tiene su propio
// ServiceCategory='Other' cuando el servicio no cae en Compute/Storage/etc.
// Si nuestro bucket se llama "Otros", el chart muestra los dos lado a lado
// y el usuario no entiende qué es qué. Caso reportado por usuario 2026-06-07.
function capTopByCost(
  rows: Array<{ period: string; category: string; total: number }>,
  topN: number,
): { rows: Array<{ period: string; category: string; total: number }>; categories: string[] } {
  const totals = new Map<string, number>();
  for (const r of rows) totals.set(r.category, (totals.get(r.category) ?? 0) + r.total);
  if (totals.size <= topN) {
    return { rows, categories: Array.from(totals.keys()) };
  }
  const top = [...totals.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, topN)
    .map(([c]) => c);
  const topSet = new Set(top);
  const next: Array<{ period: string; category: string; total: number }> = [];
  const otrosByPeriod = new Map<string, number>();
  for (const r of rows) {
    if (topSet.has(r.category)) next.push(r);
    else otrosByPeriod.set(r.period, (otrosByPeriod.get(r.period) ?? 0) + r.total);
  }
  for (const [period, total] of otrosByPeriod)
    next.push({ period, category: 'Otras categorías', total });
  return { rows: next, categories: [...top, 'Otras categorías'] };
}

// Cutoff = hace 35 días en hora del tenant. Marca dónde termina la retención
// de la gold table `daily_spend_fact` y arranca silver para queries que vayan
// más atrás. Si el cutoff se calcula en UTC, el día calendario del usuario
// puede diferir del UTC y el cutoff se desfasa 1 día.
function dailyGoldCutoff(): Date {
  return daysAgoInTenantTz(35);
}

function dailyStackColumns(stackBy: StackBy): { gold: string; silver: string } {
  switch (stackBy) {
    case 'service_category':
      return { gold: 'service_category', silver: 'ServiceCategory' };
    case 'service_name':
      return { gold: 'service_name', silver: 'ServiceName' };
    case 'sub_account_name':
      // Gold (daily_spend_fact) solo tiene sub_account_id; el nombre vive en
      // dim_sub_account (gold table refresh diario, ~50 filas) via LEFT JOIN.
      // COALESCE con el id por si la sub no aparece en la dim (edge case
      // rarísimo: facturó pero el pipeline aún no la incluyó en el rebuild
      // nightly).
      return {
        gold: 'COALESCE(sa.sub_account_name, daily_spend_fact.sub_account_id)',
        silver: 'SubAccountName',
      };
    case 'region':
      return { gold: 'region_id', silver: 'RegionId' };
    case 'charge_category':
      return { gold: 'charge_category', silver: 'ChargeCategory' };
  }
}

function monthlyStackColumn(stackBy: StackBy): string {
  // sub_account_name resuelto vía LEFT JOIN con dim_sub_account.
  // region NO existe en monthly_spend_fact → buildMonthlyTrendQuery rutea a
  // silver_focus_cost directo (esta función no se llama en ese caso).
  if (stackBy === 'sub_account_name') {
    return 'COALESCE(sa.sub_account_name, monthly_spend_fact.sub_account_id)';
  }
  return stackBy;
}

// dim_sub_account es una gold table chica (~50 filas, refresh diario) que
// mapea sub_account_id → sub_account_name. Reemplaza al subquery
// MAX(name) GROUP BY sobre silver_focus_cost que escaneaba la tabla entera
// (Codex round 3: riesgo de timeout 30s en Fabric SQL endpoint). Deployed
// por sesión paralela ~/FOCUS/ commits 0ecfba0 + f7a1c79 (2026-05-18).
const SUB_NAME_LOOKUP_JOIN = `LEFT JOIN dim_sub_account sa`;

function shouldQuerySilverDaily(f: GlobalFilters, cutoff: Date): boolean {
  const fromBeforeCutoff = f.from !== null && f.from.getTime() < cutoff.getTime();
  const toBeforeCutoff = f.to !== null && f.to.getTime() < cutoff.getTime();
  return fromBeforeCutoff || (f.from === null && toBeforeCutoff);
}

function shouldQueryGoldDaily(f: GlobalFilters, cutoff: Date): boolean {
  return f.to === null || f.to.getTime() >= cutoff.getTime();
}

function buildGoldDailyWhere(f: GlobalFilters, cutoff: Date): string {
  const clauses = [`billing_currency = '${f.cur.replace(/'/g, "''")}'`];
  if (f.from && f.from.getTime() > cutoff.getTime()) {
    clauses.push(`charge_period_start >= '${dateLit(f.from)}'`);
  } else {
    clauses.push(`charge_period_start >= '${dateLit(cutoff)}'`);
  }
  if (f.to) clauses.push(`charge_period_start <= '${dateLit(f.to)}'`);
  if (f.subs.length) clauses.push(`sub_account_id IN (${quoteList(f.subs)})`);
  return clauses.join(' AND ');
}

function buildSilverDailyWhere(f: GlobalFilters, cutoff: Date): string {
  const clauses = [
    `BillingCurrency = '${f.cur.replace(/'/g, "''")}'`,
    `ChargePeriodStart < '${dateLit(cutoff)}'`,
  ];
  if (f.from) clauses.push(`ChargePeriodStart >= '${dateLit(f.from)}'`);
  if (f.to) clauses.push(`ChargePeriodStart <= '${dateLit(f.to)}'`);
  if (f.subs.length) clauses.push(`SubAccountId IN (${quoteList(f.subs)})`);
  return clauses.join(' AND ');
}

function buildDailyTrendQuery(f: GlobalFilters, stackBy: StackBy): string {
  const cutoff = dailyGoldCutoff();
  const stack = dailyStackColumns(stackBy);
  const selects: string[] = [];

  if (shouldQuerySilverDaily(f, cutoff)) {
    selects.push(`
      SELECT ChargePeriodStart AS period, ${stack.silver} AS category, SUM(BilledCost) AS total
      FROM silver_focus_cost
      WHERE ${buildSilverDailyWhere(f, cutoff)}
      GROUP BY ChargePeriodStart, ${stack.silver}
    `);
  }

  if (shouldQueryGoldDaily(f, cutoff)) {
    const join =
      stackBy === 'sub_account_name'
        ? `${SUB_NAME_LOOKUP_JOIN} ON sa.sub_account_id = daily_spend_fact.sub_account_id`
        : '';
    selects.push(`
      SELECT charge_period_start AS period, ${stack.gold} AS category, SUM(billed_cost) AS total
      FROM daily_spend_fact
      ${join}
      WHERE ${buildGoldDailyWhere(f, cutoff)}
      GROUP BY charge_period_start, ${stack.gold}
    `);
  }

  if (selects.length === 0) {
    // Edge case: ningún branch aplicó (rango fuera de ambas ventanas).
    // Para evitar referenciar sa.sub_account_name en un FROM sin JOIN,
    // fallback al sub_account_id cuando es sub_account_name.
    const emptyCol = stackBy === 'sub_account_name' ? 'sub_account_id' : stack.gold;
    return `
      SELECT charge_period_start AS period, ${emptyCol} AS category, SUM(billed_cost) AS total
      FROM daily_spend_fact
      WHERE 1=0
      GROUP BY charge_period_start, ${emptyCol}
    `;
  }

  return `
    ${selects.join('\n    UNION ALL\n')}
    ORDER BY period
  `;
}

function buildMonthlyTrendQuery(f: GlobalFilters, stackBy: StackBy): string {
  // region NO existe en monthly_spend_fact (solo daily). Fallback a silver
  // con DATETRUNC(month, ChargePeriodStart). Más caro pero correcto.
  if (stackBy === 'region') {
    const cur = f.cur.replace(/'/g, "''");
    const subFilter = f.subs.length
      ? `AND SubAccountId IN (${f.subs.map((s) => `'${s.replace(/'/g, "''")}'`).join(',')})`
      : '';
    const fromClause = f.from ? `AND ChargePeriodStart >= '${dateLit(f.from)}'` : '';
    const toClause = f.to ? `AND ChargePeriodStart <= '${dateLit(f.to)}'` : '';
    return `
      SELECT DATETRUNC(month, ChargePeriodStart) AS period,
             RegionId AS category,
             SUM(BilledCost) AS total
      FROM silver_focus_cost
      WHERE BillingCurrency = '${cur}' ${subFilter} ${fromClause} ${toClause}
      GROUP BY DATETRUNC(month, ChargePeriodStart), RegionId
      ORDER BY period
    `;
  }

  const stackCol = monthlyStackColumn(stackBy);
  const subFilter = f.subs.length
    ? `AND monthly_spend_fact.sub_account_id IN (${f.subs.map((s) => `'${s.replace(/'/g, "''")}'`).join(',')})`
    : '';
  const fromClause = f.from ? `AND billing_month >= '${dateLit(f.from)}'` : '';
  const toClause = f.to ? `AND billing_month <= '${dateLit(f.to)}'` : '';
  const cur = f.cur.replace(/'/g, "''");
  const join =
    stackBy === 'sub_account_name'
      ? `${SUB_NAME_LOOKUP_JOIN} ON sa.sub_account_id = monthly_spend_fact.sub_account_id`
      : '';

  return `
    SELECT billing_month AS period, ${stackCol} AS category, SUM(billed_cost) AS total
    FROM monthly_spend_fact
    ${join}
    WHERE billing_currency = '${cur}' ${subFilter} ${fromClause} ${toClause}
    GROUP BY billing_month, ${stackCol}
    ORDER BY billing_month
  `;
}

export async function getTrendSeries(
  f: GlobalFilters,
  granularity: Granularity,
  stackBy: StackBy,
): Promise<{ rows: TrendRow[]; categories: string[] }> {
  if (isFakeMode()) {
    const daily = fakeDailySpend(granularity === 'month' ? 365 : 90);
    const rows = daily.map((r) => ({
      period: new Date(r.charge_period_start).toISOString().slice(0, 10),
      category:
        ((r as unknown as Record<string, unknown>)[stackBy] as string | undefined) ??
        'Uncategorized',
      total: r.total_billed,
    }));
    const capped = capTopByCost(rows, 8);
    return { rows: pivotToStacked(capped.rows), categories: capped.categories };
  }

  const query =
    granularity === 'month' ? buildMonthlyTrendQuery(f, stackBy) : buildDailyTrendQuery(f, stackBy);
  const rows = await fabricQuery<RawTrendRow>(query);

  const normalizedRows = rows.map((r) => ({
    period: new Date(r.period).toISOString().slice(0, 10),
    category: r.category ?? 'Uncategorized',
    total: Number(r.total),
  }));

  const capped = capTopByCost(normalizedRows, 8);
  return { rows: pivotToStacked(capped.rows), categories: capped.categories };
}
