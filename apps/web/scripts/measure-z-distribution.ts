/**
 * Distribución de max_abs_z en eventos de anomalía. Ayuda a decidir si la
 * columna "z máx" en /anomalies aporta o si los z extremos (rama
 * zero-stddev) son ruido suficiente para sacarla.
 *
 * Uso:
 *   FABRIC_SQL_ENDPOINT=... FABRIC_TENANT_ID=... FABRIC_CLIENT_ID=... \
 *   FABRIC_CLIENT_SECRET=... pnpm exec tsx scripts/measure-z-distribution.ts
 */
import sql from 'mssql';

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

  // Misma query que listAnomalyEvents pero solo agregando distribuciones.
  const q = `
    WITH base AS (
      SELECT
        a.charge_period_start, a.sub_account_id, a.service_name, a.region_id,
        a.effective_cost, a.rolling_30d_avg, a.z_score,
        ABS(a.effective_cost - a.rolling_30d_avg) AS impact,
        DATEDIFF(day, '2000-01-01', a.charge_period_start) AS d_idx
      FROM daily_anomaly_baseline a
      WHERE a.is_anomaly = 1 AND ABS(a.z_score) >= 2
        AND a.charge_period_start >= DATEADD(day, -90, GETUTCDATE())
    ),
    ranked AS (
      SELECT *, ROW_NUMBER() OVER (
        PARTITION BY sub_account_id, service_name, region_id ORDER BY charge_period_start
      ) AS rn FROM base
    ),
    grouped AS (SELECT *, (d_idx - rn) AS grp FROM ranked),
    events AS (
      SELECT
        sub_account_id, service_name, region_id, grp,
        SUM(impact) AS total_impact,
        MAX(ABS(z_score)) AS max_abs_z
      FROM grouped
      GROUP BY sub_account_id, service_name, region_id, grp
    )
    SELECT
      CASE
        WHEN max_abs_z < 5 THEN '01_z_<5'
        WHEN max_abs_z < 10 THEN '02_z_5-10'
        WHEN max_abs_z < 100 THEN '03_z_10-100'
        WHEN max_abs_z < 1000 THEN '04_z_100-1k'
        ELSE '05_z_>=1k'
      END AS bucket,
      COUNT(*) AS n,
      MIN(max_abs_z) AS min_z,
      MAX(max_abs_z) AS max_z,
      AVG(total_impact) AS avg_impact
    FROM events
    GROUP BY CASE
      WHEN max_abs_z < 5 THEN '01_z_<5'
      WHEN max_abs_z < 10 THEN '02_z_5-10'
      WHEN max_abs_z < 100 THEN '03_z_10-100'
      WHEN max_abs_z < 1000 THEN '04_z_100-1k'
      ELSE '05_z_>=1k'
    END
    ORDER BY bucket
  `;

  const r = await pool.request().query(q);
  console.log('Distribución de max_abs_z en eventos (last 90d):');
  console.log('bucket          n   min_z         max_z         avg_impact');
  for (const row of r.recordset) {
    console.log(
      `${row.bucket.padEnd(14)}${row.n.toString().padStart(4)}   ${Number(row.min_z).toFixed(2).padStart(9)}   ${Number(row.max_z).toFixed(2).padStart(11)}   $${Number(row.avg_impact).toFixed(2).padStart(9)}`,
    );
  }
  const total = r.recordset.reduce((a: number, b) => a + Number(b.n), 0);
  console.log(`\nTotal eventos: ${total}`);

  await pool.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
