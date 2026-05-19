/**
 * Sanity check del D-1 undercounting (2026-05-18).
 *
 * Mide cuánto subestima el gasto del último día disponible vs días estables.
 * Cuantifica el problema antes de elegir el fix (banner UI vs pipeline backfill).
 *
 * Hipótesis: D-1 a D-3 reportan menor del valor real porque Azure CM no terminó
 * de calcular charges; D-7+ son estables.
 *
 * Método: para cada día reciente, comparar el spend con el mismo weekday 2
 * semanas atrás (ya estable) para eliminar seasonality. Si D-1 reporta <90%
 * del baseline → confirma undercount.
 *
 * Run:
 *   cd apps/web
 *   KV_FINAIOPS_URI=https://kv-finaiops-prod.vault.azure.net \
 *   KV_FABRIC_URI=https://kv-finaiops-prod.vault.azure.net \
 *   pnpm exec tsx scripts/sanity-check-d-minus-1-undercounting.ts
 */
import { fabricQuery } from '../src/lib/fabric/pool';
import { closeFabricPool } from '../src/lib/fabric/pool';

interface DayRow {
  day: Date;
  total: number;
  pct_vs_2wk_ago: number | null;
  days_ago: number;
  same_dow_2wk_ago: number | null;
}

async function main() {
  console.log('\n=== Q1: Spend por día (últimos 14 días) vs mismo weekday 2 semanas atrás ===\n');

  const rows = await fabricQuery<DayRow>(`
    WITH spend_by_day AS (
      SELECT
        CAST(ChargePeriodStart AS DATE) AS day,
        SUM(BilledCost) AS total,
        DATEPART(weekday, ChargePeriodStart) AS dow
      FROM silver_focus_cost
      WHERE ChargePeriodStart >= DATEADD(day, -28, CAST(GETDATE() AS DATE))
        AND ChargePeriodStart < CAST(GETDATE() AS DATE)
      GROUP BY CAST(ChargePeriodStart AS DATE), DATEPART(weekday, ChargePeriodStart)
    )
    SELECT
      recent.day,
      recent.total,
      prior.total AS same_dow_2wk_ago,
      CASE
        WHEN prior.total IS NULL OR prior.total = 0 THEN NULL
        ELSE ROUND(100.0 * recent.total / prior.total, 1)
      END AS pct_vs_2wk_ago,
      DATEDIFF(day, recent.day, CAST(GETDATE() AS DATE)) AS days_ago
    FROM spend_by_day recent
    LEFT JOIN spend_by_day prior
      ON prior.dow = recent.dow
      AND prior.day = DATEADD(day, -14, recent.day)
    WHERE recent.day >= DATEADD(day, -10, CAST(GETDATE() AS DATE))
    ORDER BY recent.day DESC
  `);

  if (rows.length === 0) {
    console.log('❌ Sin filas — pipeline puede estar vacío o el rango está fuera de data.');
    return;
  }

  const fmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
  console.log('day            | days_ago | total       | vs mismo weekday hace 2 sem | %');
  console.log('---------------|----------|-------------|-----------------------------|------');
  for (const r of rows) {
    const dayStr = new Date(r.day).toISOString().slice(0, 10);
    const total = fmt.format(Number(r.total));
    const prior = r.same_dow_2wk_ago === null ? '—' : fmt.format(Number(r.same_dow_2wk_ago));
    const pct = r.pct_vs_2wk_ago === null ? '—' : `${r.pct_vs_2wk_ago}%`;
    const flag =
      r.pct_vs_2wk_ago !== null && r.pct_vs_2wk_ago < 85 && r.days_ago <= 5 ? ' ⚠ subestima' : '';
    console.log(
      `${dayStr}    | ${String(r.days_ago).padStart(8)} | ${total.padStart(11)} | ${prior.padStart(27)} | ${pct.padStart(5)}${flag}`,
    );
  }

  console.log('\n=== Interpretación ===\n');
  const d1 = rows.find((r) => Number(r.days_ago) === 1);
  const d2 = rows.find((r) => Number(r.days_ago) === 2);
  const d7 = rows.find((r) => Number(r.days_ago) === 7);

  if (d1 && d1.pct_vs_2wk_ago !== null) {
    const pct = Number(d1.pct_vs_2wk_ago);
    if (pct < 80) {
      console.log(`🔴 D-1 reporta ${pct}% del baseline → undercount serio (~${100 - pct}%).`);
      console.log('   Recomendación: Opción 4 (banner + pipeline backfill window).');
    } else if (pct < 95) {
      console.log(`🟡 D-1 reporta ${pct}% del baseline → undercount leve (~${100 - pct}%).`);
      console.log('   Recomendación: Opción 1 (banner UI), considerar pipeline backfill si crece.');
    } else {
      console.log(`🟢 D-1 reporta ${pct}% — no hay undercount significativo.`);
      console.log('   Tal vez el pipeline ya hace backfill o el export es lento pero completo.');
    }
  } else {
    console.log('⚠ No hay data de D-1; verificar pipeline schedule.');
  }

  if (d7 && d7.pct_vs_2wk_ago !== null) {
    console.log(`   Referencia: D-7 reporta ${d7.pct_vs_2wk_ago}% (debería estar cerca de 100%).`);
  }
  if (d2 && d2.pct_vs_2wk_ago !== null) {
    console.log(`   Referencia: D-2 reporta ${d2.pct_vs_2wk_ago}%.`);
  }

  console.log(
    '\n=== Q2: Breakdown por ServiceCategory para D-1 (qué servicios están más atrás) ===\n',
  );

  const byCategory = await fabricQuery<{
    service_category: string;
    d1_total: number;
    baseline_total: number;
    pct: number | null;
  }>(`
    WITH d1 AS (
      SELECT ServiceCategory AS service_category, SUM(BilledCost) AS total
      FROM silver_focus_cost
      WHERE CAST(ChargePeriodStart AS DATE) = DATEADD(day, -1, CAST(GETDATE() AS DATE))
      GROUP BY ServiceCategory
    ),
    baseline AS (
      SELECT ServiceCategory AS service_category, AVG(daily_total) AS avg_daily
      FROM (
        SELECT ServiceCategory, CAST(ChargePeriodStart AS DATE) AS day, SUM(BilledCost) AS daily_total
        FROM silver_focus_cost
        WHERE ChargePeriodStart BETWEEN DATEADD(day, -14, CAST(GETDATE() AS DATE))
                                    AND DATEADD(day, -7, CAST(GETDATE() AS DATE))
        GROUP BY ServiceCategory, CAST(ChargePeriodStart AS DATE)
      ) sub
      GROUP BY ServiceCategory
    )
    SELECT TOP 10
      COALESCE(d1.service_category, b.service_category) AS service_category,
      ISNULL(d1.total, 0) AS d1_total,
      ISNULL(b.avg_daily, 0) AS baseline_total,
      CASE
        WHEN b.avg_daily IS NULL OR b.avg_daily = 0 THEN NULL
        ELSE ROUND(100.0 * ISNULL(d1.total, 0) / b.avg_daily, 1)
      END AS pct
    FROM d1
    FULL OUTER JOIN baseline b ON b.service_category = d1.service_category
    ORDER BY ISNULL(b.avg_daily, 0) DESC
  `);

  console.log('service_category           | D-1         | baseline    | % vs baseline');
  console.log('---------------------------|-------------|-------------|--------------');
  for (const r of byCategory) {
    const cat = (r.service_category || '(null)').padEnd(26).slice(0, 26);
    const d1t = fmt.format(Number(r.d1_total));
    const bt = fmt.format(Number(r.baseline_total));
    const pct = r.pct === null ? '—' : `${r.pct}%`;
    const flag = r.pct !== null && Number(r.pct) < 80 ? ' ⚠' : '';
    console.log(`${cat} | ${d1t.padStart(11)} | ${bt.padStart(11)} | ${pct.padStart(7)}${flag}`);
  }

  console.log('\n=== Q3: Latest ChargePeriodStart en silver (cuándo termina la data) ===\n');
  const latest = await fabricQuery<{ max_date: Date; row_count: number }>(`
    SELECT MAX(ChargePeriodStart) AS max_date, COUNT(*) AS row_count
    FROM silver_focus_cost
  `);
  if (latest[0]) {
    const maxDate = new Date(latest[0].max_date).toISOString();
    console.log(`Última ChargePeriodStart en silver: ${maxDate}`);
    console.log(`Total filas en silver: ${Number(latest[0].row_count).toLocaleString()}`);
    const now = new Date();
    const lag = Math.floor((now.getTime() - new Date(latest[0].max_date).getTime()) / 86_400_000);
    console.log(`Lag vs hoy: ${lag} días`);
  }
}

main()
  .catch((err) => {
    console.error('ERROR:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeFabricPool();
  });
