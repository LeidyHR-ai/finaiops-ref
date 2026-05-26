/**
 * Verifica el SQL nuevo de `listAnomalyEvents` contra Fabric.
 *
 * Confirma:
 *  - El query corre sin errores de sintaxis.
 *  - El dedup (días consecutivos del mismo combo) reduce el conteo de filas.
 *  - El ordenamiento por SUM(impact) DESC coincide con lo esperado.
 *
 * Uso (con SP creds explícitas, sin KV):
 *   FABRIC_SQL_ENDPOINT=... FABRIC_TENANT_ID=... FABRIC_CLIENT_ID=... \
 *   FABRIC_CLIENT_SECRET=... pnpm exec tsx scripts/verify-anomaly-events.ts
 */
import sql from 'mssql';

const fmtUsd = (n: number) => '$' + n.toLocaleString('en-US', { maximumFractionDigits: 0 });

async function main() {
  const pool = await new sql.ConnectionPool({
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

  // Mismo query que `listAnomalyEvents` para últimos 90 días, sin currency join.
  const fromDate = '2026-02-25'; // 90 días atrás aprox.
  const q = `
    WITH base AS (
      SELECT
        a.charge_period_start,
        a.sub_account_id,
        a.service_name,
        a.region_id,
        a.effective_cost,
        a.rolling_30d_avg,
        a.z_score,
        ABS(a.effective_cost - a.rolling_30d_avg) AS impact,
        DATEDIFF(day, '2000-01-01', a.charge_period_start) AS d_idx
      FROM daily_anomaly_baseline a
      WHERE a.is_anomaly = 1 AND ABS(a.z_score) >= 2
        AND a.charge_period_start >= '${fromDate}'
    ),
    ranked AS (
      SELECT *,
        ROW_NUMBER() OVER (
          PARTITION BY sub_account_id, service_name, region_id
          ORDER BY charge_period_start
        ) AS rn
      FROM base
    ),
    grouped AS (
      SELECT *, (d_idx - rn) AS grp FROM ranked
    )
    SELECT TOP 20
      sub_account_id,
      service_name,
      region_id,
      MIN(charge_period_start) AS event_start,
      MAX(charge_period_start) AS event_end,
      COUNT(*) AS event_days,
      SUM(impact) AS total_impact,
      MAX(ABS(z_score)) AS max_abs_z,
      SUM(effective_cost) AS total_cost,
      AVG(rolling_30d_avg) AS avg_baseline
    FROM grouped
    GROUP BY sub_account_id, service_name, region_id, grp
    ORDER BY SUM(impact) DESC
  `;

  const result = await pool.request().query(q);
  const events = result.recordset;

  // Conteo total con TOP fuera
  const countQ = `
    WITH base AS (
      SELECT a.charge_period_start, a.sub_account_id, a.service_name, a.region_id,
        DATEDIFF(day, '2000-01-01', a.charge_period_start) AS d_idx
      FROM daily_anomaly_baseline a
      WHERE a.is_anomaly = 1 AND ABS(a.z_score) >= 2
        AND a.charge_period_start >= '${fromDate}'
    ),
    ranked AS (
      SELECT *,
        ROW_NUMBER() OVER (PARTITION BY sub_account_id, service_name, region_id ORDER BY charge_period_start) AS rn
      FROM base
    )
    SELECT
      COUNT(*) AS raw_rows,
      COUNT(DISTINCT CONCAT(sub_account_id, '|', service_name, '|', region_id, '|', (d_idx - rn))) AS events
    FROM ranked
  `;
  const countResult = await pool.request().query(countQ);
  const c = countResult.recordset[0];
  console.log(`Window: ${fromDate} → today`);
  console.log(
    `Filas crudas (is_anomaly=1 y |z|>=2): ${Number(c.raw_rows).toLocaleString()} | Eventos agrupados: ${Number(c.events).toLocaleString()} | Factor: ${(Number(c.raw_rows) / Math.max(1, Number(c.events))).toFixed(2)}x`,
  );
  console.log();

  console.log('Top 20 eventos por $impact:');
  console.log(
    'fechas                          sub(last8)  service                    días  total_cost   impact    z máx',
  );
  for (const e of events) {
    const start = new Date(e.event_start).toISOString().slice(0, 10);
    const end = new Date(e.event_end).toISOString().slice(0, 10);
    const range = start === end ? `${start}            ` : `${start} → ${end}`;
    const sub = (e.sub_account_id as string).slice(-8);
    console.log(
      `${range}  ${sub.padEnd(10)}  ${(e.service_name as string).padEnd(26).slice(0, 26)} ${e.event_days.toString().padStart(4)}  ${fmtUsd(Number(e.total_cost)).padStart(9)}  ${fmtUsd(Number(e.total_impact)).padStart(8)}  ${Number(e.max_abs_z).toFixed(2).padStart(7)}`,
    );
  }

  await pool.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
