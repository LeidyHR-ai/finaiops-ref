/**
 * Mide la distribución real de severities y $impact en `daily_anomaly_baseline`.
 *
 * Standalone: conecta directo via mssql + SP (sin KV). Útil cuando az CLI tiene
 * MFA expirado y DefaultAzureCredential falla, pero el SP secret está disponible.
 *
 * Uso:
 *   FABRIC_SQL_ENDPOINT=... FABRIC_TENANT_ID=... FABRIC_CLIENT_ID=... \
 *   FABRIC_CLIENT_SECRET=... pnpm exec tsx scripts/measure-anomaly-distribution.ts
 */
import sql from 'mssql';

const fmtUsd = (n: number) => '$' + n.toLocaleString('en-US', { maximumFractionDigits: 0 });

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (base + 1 < sorted.length) return sorted[base]! + rest * (sorted[base + 1]! - sorted[base]!);
  return sorted[base]!;
}

interface MethodRow {
  anomaly_method: string;
  total_rows: number;
  flagged: number;
}
interface ImpactRow {
  z_score: number;
  impact: number;
  effective_cost: number;
  rolling_30d_avg: number;
}
interface TopRow {
  charge_period_start: Date;
  sub_account_id: string;
  service_name: string;
  region_id: string;
  effective_cost: number;
  rolling_30d_avg: number;
  z_score: number;
  anomaly_method: string;
  impact: number;
}

let pool: sql.ConnectionPool | null = null;

async function q<T>(query: string): Promise<T[]> {
  const p = pool!;
  const r = await p.request().query<T>(query);
  return r.recordset as T[];
}

async function reportWindow(label: string, dateFilter: string) {
  console.log(`\n========== ${label} ==========\n`);

  const methods = await q<MethodRow>(`
    SELECT anomaly_method, COUNT(*) AS total_rows, SUM(CAST(is_anomaly AS INT)) AS flagged
    FROM daily_anomaly_baseline
    WHERE 1=1 ${dateFilter}
    GROUP BY anomaly_method
    ORDER BY total_rows DESC
  `);
  console.log('-- By anomaly_method --');
  console.log('method                              total_rows       flagged    flag_rate');
  for (const m of methods) {
    const rate =
      m.total_rows > 0 ? ((Number(m.flagged) / Number(m.total_rows)) * 100).toFixed(2) + '%' : '—';
    console.log(
      `${m.anomaly_method.padEnd(36)}${Number(m.total_rows).toLocaleString().padStart(12)}${Number(m.flagged).toLocaleString().padStart(13)}${rate.padStart(12)}`,
    );
  }
  console.log();

  const rows = await q<ImpactRow>(`
    SELECT z_score,
           ABS(effective_cost - rolling_30d_avg) AS impact,
           effective_cost,
           rolling_30d_avg
    FROM daily_anomaly_baseline
    WHERE is_anomaly = 1 ${dateFilter}
  `);

  const buckets: Record<'HIGH' | 'MEDIUM' | 'LOW', number[]> = { HIGH: [], MEDIUM: [], LOW: [] };
  for (const r of rows) {
    const az = Math.abs(Number(r.z_score));
    const impact = Number(r.impact);
    const sev = az >= 4 ? 'HIGH' : az >= 3 ? 'MEDIUM' : 'LOW';
    buckets[sev].push(impact);
  }

  console.log('-- Severity (is_anomaly=1) --');
  console.log(
    'severity        n    total_$impact      avg_$    median_$      p90_$      p99_$       max_$',
  );
  for (const sev of ['HIGH', 'MEDIUM', 'LOW'] as const) {
    const arr = buckets[sev].slice().sort((a, b) => a - b);
    if (arr.length === 0) {
      console.log(
        `${sev.padEnd(10)}    0       —           —          —          —          —          —`,
      );
      continue;
    }
    const total = arr.reduce((a, b) => a + b, 0);
    const avg = total / arr.length;
    const med = quantile(arr, 0.5);
    const p90 = quantile(arr, 0.9);
    const p99 = quantile(arr, 0.99);
    const max = arr[arr.length - 1]!;
    console.log(
      `${sev.padEnd(10)}${arr.length.toString().padStart(5)}  ${fmtUsd(total).padStart(15)}  ${fmtUsd(avg).padStart(8)}  ${fmtUsd(med).padStart(9)}  ${fmtUsd(p90).padStart(9)}  ${fmtUsd(p99).padStart(9)}  ${fmtUsd(max).padStart(10)}`,
    );
  }
  console.log();

  console.log('-- $impact buckets (is_anomaly=1) --');
  const allImpacts = rows.map((r) => Number(r.impact));
  const bs: [string, (x: number) => boolean][] = [
    ['<$1', (x) => x < 1],
    ['<$10', (x) => x >= 1 && x < 10],
    ['<$100', (x) => x >= 10 && x < 100],
    ['<$1k', (x) => x >= 100 && x < 1000],
    ['<$10k', (x) => x >= 1000 && x < 10000],
    ['>=$10k', (x) => x >= 10000],
  ];
  for (const [lbl, fn] of bs) {
    const n = allImpacts.filter(fn).length;
    const pct = allImpacts.length > 0 ? ((n / allImpacts.length) * 100).toFixed(1) + '%' : '—';
    console.log(`  ${lbl.padEnd(10)}${n.toString().padStart(7)}   ${pct.padStart(6)}`);
  }
  console.log(`  TOTAL     ${allImpacts.length.toString().padStart(7)}`);
}

async function main() {
  pool = await new sql.ConnectionPool({
    server: process.env.FABRIC_SQL_ENDPOINT!,
    database: 'lh_focus_data',
    authentication: {
      type: 'azure-active-directory-service-principal-secret',
      options: {
        clientId: process.env.FABRIC_CLIENT_ID!,
        clientSecret: process.env.FABRIC_CLIENT_SECRET!,
        tenantId: process.env.FABRIC_TENANT_ID!,
      },
    },
    options: { encrypt: true, trustServerCertificate: false, requestTimeout: 60_000 },
  }).connect();

  console.log('Querying daily_anomaly_baseline...');
  const overall = await q<{ total: number; flagged: number; min_d: Date; max_d: Date }>(`
    SELECT COUNT(*) AS total, SUM(CAST(is_anomaly AS INT)) AS flagged,
           MIN(charge_period_start) AS min_d, MAX(charge_period_start) AS max_d
    FROM daily_anomaly_baseline
  `);
  const o = overall[0]!;
  console.log(
    `Rows: ${Number(o.total).toLocaleString()} | flagged: ${Number(o.flagged).toLocaleString()} | ${new Date(o.min_d).toISOString().slice(0, 10)} → ${new Date(o.max_d).toISOString().slice(0, 10)}`,
  );

  await reportWindow('ALL-TIME', '');
  await reportWindow('LAST 90 DAYS', `AND charge_period_start >= DATEADD(day, -90, GETUTCDATE())`);
  await reportWindow('LAST 30 DAYS', `AND charge_period_start >= DATEADD(day, -30, GETUTCDATE())`);

  const top = await q<TopRow>(`
    SELECT TOP 10
      charge_period_start, sub_account_id, service_name, region_id,
      effective_cost, rolling_30d_avg, z_score, anomaly_method,
      ABS(effective_cost - rolling_30d_avg) AS impact
    FROM daily_anomaly_baseline
    WHERE is_anomaly = 1
      AND charge_period_start >= DATEADD(day, -90, GETUTCDATE())
    ORDER BY ABS(effective_cost - rolling_30d_avg) DESC
  `);
  console.log('\n========== TOP 10 by $impact (last 90d) ==========');
  console.log(
    'date        sub(last8)   service                    region        cost   baseline       z  method',
  );
  for (const r of top) {
    const date = new Date(r.charge_period_start).toISOString().slice(0, 10);
    const sub = r.sub_account_id.slice(-8);
    console.log(
      `${date}  ${sub.padEnd(10)}  ${r.service_name.padEnd(26).slice(0, 26)} ${(r.region_id ?? '—').padEnd(10).slice(0, 10)} ${fmtUsd(Number(r.effective_cost)).padStart(8)} ${fmtUsd(Number(r.rolling_30d_avg)).padStart(9)} ${Number(r.z_score).toFixed(2).padStart(7)}  ${r.anomaly_method}`,
    );
  }

  const uiDefault = await q<{ shown: number; hidden: number; total: number }>(`
    SELECT
      SUM(CASE WHEN ABS(z_score) >= 3 THEN 1 ELSE 0 END) AS shown,
      SUM(CASE WHEN ABS(z_score) < 3 THEN 1 ELSE 0 END) AS hidden,
      COUNT(*) AS total
    FROM daily_anomaly_baseline
    WHERE is_anomaly = 1
      AND charge_period_start >= DATEADD(day, -90, GETUTCDATE())
  `);
  const u = uiDefault[0]!;
  console.log('\n========== UI default coverage (last 90d) ==========');
  console.log(
    `UI muestra HIGH+MEDIUM: ${Number(u.shown).toLocaleString()} de ${Number(u.total).toLocaleString()} (${((Number(u.shown) / Number(u.total)) * 100).toFixed(1)}%) — esconde ${Number(u.hidden).toLocaleString()}.`,
  );

  const spikeDrop = await q<{ pos: number; neg: number; zero: number }>(`
    SELECT
      SUM(CASE WHEN z_score > 0 THEN 1 ELSE 0 END) AS pos,
      SUM(CASE WHEN z_score < 0 THEN 1 ELSE 0 END) AS neg,
      SUM(CASE WHEN z_score = 0 THEN 1 ELSE 0 END) AS zero
    FROM daily_anomaly_baseline
    WHERE is_anomaly = 1
      AND charge_period_start >= DATEADD(day, -90, GETUTCDATE())
  `);
  console.log('\n========== Spike vs drop (last 90d, is_anomaly=1) ==========');
  console.log(spikeDrop[0]);

  // Same: pero contando TODAS las filas (no sólo is_anomaly=1) — para ver cuántos drops "perdidos"
  const allZ = await q<{ pos_gt3: number; neg_lt_minus3: number; total: number }>(`
    SELECT
      SUM(CASE WHEN z_score > 3 THEN 1 ELSE 0 END) AS pos_gt3,
      SUM(CASE WHEN z_score < -3 THEN 1 ELSE 0 END) AS neg_lt_minus3,
      COUNT(*) AS total
    FROM daily_anomaly_baseline
    WHERE charge_period_start >= DATEADD(day, -90, GETUTCDATE())
  `);
  console.log('\n========== Drops perdidos (last 90d, all rows) ==========');
  const zRow = allZ[0]!;
  console.log('z>3 (flagged como anomalía):', Number(zRow.pos_gt3));
  console.log('z<-3 (drops, NUNCA flagged):', Number(zRow.neg_lt_minus3));
  console.log('total rows en ventana:', Number(zRow.total));

  // First-occurrence vs recurring: cuántas anomalías por (sub,service,region) en últimos 90d
  const cluster = await q<{ buckets_n: number; events: number }>(`
    WITH per_group AS (
      SELECT sub_account_id, service_name, region_id, COUNT(*) AS n
      FROM daily_anomaly_baseline
      WHERE is_anomaly = 1
        AND charge_period_start >= DATEADD(day, -90, GETUTCDATE())
      GROUP BY sub_account_id, service_name, region_id
    )
    SELECT COUNT(*) AS buckets_n, SUM(n) AS events FROM per_group
  `);
  console.log('\n========== Duplicación de anomalías (last 90d) ==========');
  const c = cluster[0]!;
  console.log(
    `${Number(c.events)} anomalías ocurren en ${Number(c.buckets_n)} combinaciones únicas (sub × service × region) → factor ${(Number(c.events) / Math.max(1, Number(c.buckets_n))).toFixed(2)}x`,
  );

  // Distribución de cuántos días tiene cada combo
  const groupHist = await q<{ bucket: string; n: number }>(`
    WITH per_group AS (
      SELECT sub_account_id, service_name, region_id, COUNT(*) AS n
      FROM daily_anomaly_baseline
      WHERE is_anomaly = 1
        AND charge_period_start >= DATEADD(day, -90, GETUTCDATE())
      GROUP BY sub_account_id, service_name, region_id
    )
    SELECT
      CASE WHEN n=1 THEN '1 día'
           WHEN n<=3 THEN '2-3 días'
           WHEN n<=7 THEN '4-7 días'
           WHEN n<=30 THEN '8-30 días'
           ELSE '>30 días'
      END AS bucket,
      COUNT(*) AS n
    FROM per_group
    GROUP BY
      CASE WHEN n=1 THEN '1 día'
           WHEN n<=3 THEN '2-3 días'
           WHEN n<=7 THEN '4-7 días'
           WHEN n<=30 THEN '8-30 días'
           ELSE '>30 días'
      END
  `);
  console.log('-- Cuántos días tiene cada combo (sub,service,region):');
  for (const g of groupHist)
    console.log(`  ${g.bucket.padEnd(12)}${Number(g.n).toString().padStart(6)} combos`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => pool?.close());
