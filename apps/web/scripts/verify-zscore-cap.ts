/**
 * Verifica que el fix two-sided + clamp [-100, 100] del anomaly engine
 * (`~/FOCUS/` 2026-05-26) sigue activo en datos recientes.
 *
 * Dos verificaciones (del doc `~/FOCUS/docs/operations/2026-05-26-anomaly-two-sided-and-clamp.md`):
 *   1) MAX(ABS(z_score)) en los últimos 90 días debe ser ≤ 100 (cap activo).
 *   2) drops_flagged (z < -3) > 0 en eventos flageados (two-sided activo).
 *
 * Uso (con az login activo, sin necesidad de exportar FABRIC_* a mano):
 *   pnpm exec tsx scripts/verify-zscore-cap.ts
 *
 * Alternativa (creds explícitas, sin KV):
 *   FABRIC_SQL_ENDPOINT=... FABRIC_TENANT_ID=... FABRIC_CLIENT_ID=... \
 *   FABRIC_CLIENT_SECRET=... pnpm exec tsx scripts/verify-zscore-cap.ts
 */
import sql from 'mssql';
import { DefaultAzureCredential } from '@azure/identity';
import { SecretClient } from '@azure/keyvault-secrets';

interface FabricCreds {
  clientId: string;
  clientSecret: string;
  tenantId: string;
  sqlEndpoint: string;
}

async function resolveFabricCreds(): Promise<FabricCreds> {
  // Modo 1: env vars explícitas (pattern de scripts hermanos).
  if (
    process.env.FABRIC_SQL_ENDPOINT &&
    process.env.FABRIC_TENANT_ID &&
    process.env.FABRIC_CLIENT_ID &&
    process.env.FABRIC_CLIENT_SECRET
  ) {
    return {
      sqlEndpoint: process.env.FABRIC_SQL_ENDPOINT,
      tenantId: process.env.FABRIC_TENANT_ID,
      clientId: process.env.FABRIC_CLIENT_ID,
      clientSecret: process.env.FABRIC_CLIENT_SECRET,
    };
  }
  // Modo 2: az login + KV (más simple para corridas manuales).
  const vaultUri = process.env.KV_FABRIC_URI ?? 'https://kv-finaiops-prod.vault.azure.net';
  const client = new SecretClient(vaultUri, new DefaultAzureCredential());
  const secret = await client.getSecret('fabric-creds-test');
  if (!secret.value) throw new Error('Secret fabric-creds-test is empty in KV');
  return JSON.parse(secret.value) as FabricCreds;
}

async function main() {
  const creds = await resolveFabricCreds();
  const pool = await new sql.ConnectionPool({
    server: creds.sqlEndpoint,
    database: 'lh_focus_data',
    authentication: {
      type: 'azure-active-directory-service-principal-secret',
      options: {
        clientId: creds.clientId,
        clientSecret: creds.clientSecret,
        tenantId: creds.tenantId,
      },
    },
    options: { encrypt: true, trustServerCertificate: false, requestTimeout: 60_000 },
  }).connect();

  const capQ = `
    SELECT
      MAX(ABS(z_score)) AS max_abs_z,
      MIN(z_score)      AS min_z,
      MAX(z_score)      AS max_z,
      COUNT(*)          AS rows_window
    FROM daily_anomaly_baseline
    WHERE charge_period_start >= DATEADD(day, -90, GETUTCDATE())
  `;

  const flagQ = `
    SELECT
      SUM(CASE WHEN z_score >  3 THEN 1 ELSE 0 END) AS spikes_flagged,
      SUM(CASE WHEN z_score < -3 THEN 1 ELSE 0 END) AS drops_flagged,
      COUNT(*)                                       AS total_flagged
    FROM daily_anomaly_baseline
    WHERE is_anomaly = 1
      AND charge_period_start >= DATEADD(day, -90, GETUTCDATE())
  `;

  const [cap, flag] = await Promise.all([pool.request().query(capQ), pool.request().query(flagQ)]);
  const c = cap.recordset[0];
  const f = flag.recordset[0];

  const maxAbsZ = Number(c.max_abs_z);
  const minZ = Number(c.min_z);
  const maxZ = Number(c.max_z);
  const rowsWindow = Number(c.rows_window);
  const spikes = Number(f.spikes_flagged ?? 0);
  const drops = Number(f.drops_flagged ?? 0);
  const totalFlagged = Number(f.total_flagged ?? 0);

  const capPass = Number.isFinite(maxAbsZ) && maxAbsZ <= 100;
  const dropsPass = drops > 0;

  console.log('=== Verificación anomaly engine — últimos 90 días ===');
  console.log();
  console.log('1) Cap [-100, 100] activo');
  console.log(`   Filas en ventana:    ${rowsWindow.toLocaleString()}`);
  console.log(`   MAX(ABS(z_score)):   ${maxAbsZ.toFixed(4)}`);
  console.log(`   MIN(z_score):        ${minZ.toFixed(4)}`);
  console.log(`   MAX(z_score):        ${maxZ.toFixed(4)}`);
  console.log(`   → Esperado: ≤ 100      ${capPass ? 'PASS' : 'FAIL'}`);
  console.log();
  console.log('2) Two-sided flag (drops detectados)');
  console.log(`   Total flagged:       ${totalFlagged.toLocaleString()}`);
  console.log(`   Spikes (z > 3):      ${spikes.toLocaleString()}`);
  console.log(`   Drops  (z < -3):     ${drops.toLocaleString()}`);
  console.log(`   → Esperado: drops > 0  ${dropsPass ? 'PASS' : 'FAIL'}`);
  console.log();

  await pool.close();

  if (!capPass || !dropsPass) process.exit(2);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
