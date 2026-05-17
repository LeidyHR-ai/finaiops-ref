/**
 * Validación post-deploy de `daily_spend_by_tag` (deployed 2026-05-16).
 *
 * Corre las 3 queries documentadas en agents/library/daily_spend_by_tag_validation.sql:
 *   1. Cardinalidad + ventana
 *   2. Sanity tagged/untagged por día (últimos 7)
 *   3. Cost per Application (últimos 7 días)
 *
 * Uso (requiere `az login` reciente al tenant TI724):
 *   cd apps/web
 *   KV_FINAIOPS_URI=https://kv-finaiops-prod.vault.azure.net \
 *   KV_FABRIC_URI=https://kv-finaiops-prod.vault.azure.net \
 *   pnpm exec tsx scripts/validate-daily-spend-by-tag.ts
 */
import { fabricQuery, closeFabricPool } from '../src/lib/fabric/pool';

async function main() {
  console.log('\n=== Diagnóstico previo — tablas visibles al SQL endpoint ===\n');
  const tables = await fabricQuery<{
    TABLE_SCHEMA: string;
    TABLE_NAME: string;
  }>(`
    SELECT TABLE_SCHEMA, TABLE_NAME
    FROM INFORMATION_SCHEMA.TABLES
    WHERE TABLE_TYPE = 'BASE TABLE'
    ORDER BY TABLE_NAME
  `);
  console.table(tables);

  const hasDaily = tables.some((t) => t.TABLE_NAME === 'daily_spend_by_tag');
  const hasMonthly = tables.some((t) => t.TABLE_NAME === 'monthly_spend_by_tag');
  console.log(`\n[diag] monthly_spend_by_tag visible: ${hasMonthly}`);
  console.log(`[diag] daily_spend_by_tag visible:   ${hasDaily}`);

  if (!hasDaily) {
    console.log(
      '\n⚠️  daily_spend_by_tag NO está visible al SQL endpoint todavía.\n' +
        '   Probable causa: lag de metadata sync del SQL analytics endpoint de Fabric\n' +
        '   (la tabla existe como Delta en OneLake pero el endpoint no la registró aún).\n' +
        '   Acción: esperar el sync auto (usualmente <1h) o forzar refresh manual desde\n' +
        '   el SQL analytics endpoint en el Fabric portal (lakehouse → settings → refresh).\n',
    );
    return;
  }

  console.log('\n=== Query 1 — Cardinalidad y ventana ===\n');
  const q1 = await fabricQuery<{
    rows_: number;
    keys_: number;
    min_d: Date;
    max_d: Date;
  }>(`
    SELECT
      COUNT(*) AS rows_,
      COUNT(DISTINCT tag_key) AS keys_,
      MIN(charge_period_start) AS min_d,
      MAX(charge_period_start) AS max_d
    FROM daily_spend_by_tag
  `);
  console.log(q1);

  console.log('\n=== Query 2 — Sanity tagged vs untagged (últimos 7 días) ===\n');
  const q2 = await fabricQuery<{
    charge_period_start: Date;
    untagged: number;
    tagged: number;
  }>(`
    SELECT TOP 7
      charge_period_start,
      SUM(CASE WHEN tag_value = '_untagged_' THEN billed_cost ELSE 0 END) AS untagged,
      SUM(CASE WHEN tag_value <> '_untagged_' THEN billed_cost ELSE 0 END) AS tagged
    FROM daily_spend_by_tag
    GROUP BY charge_period_start
    ORDER BY charge_period_start DESC
  `);
  console.table(q2);

  console.log('\n=== Query 3 — Cost per Application (últimos 7 días) ===\n');
  const q3 = await fabricQuery<{
    charge_period_start: Date;
    aplicacion: string;
    costo: number;
    facturado: number;
  }>(`
    SELECT
      charge_period_start,
      tag_value AS aplicacion,
      SUM(effective_cost) AS costo,
      SUM(billed_cost) AS facturado
    FROM daily_spend_by_tag
    WHERE tag_key = 'Application'
      AND tag_value <> '_untagged_'
      AND charge_period_start >= DATEADD(day, -7, GETDATE())
    GROUP BY charge_period_start, tag_value
    ORDER BY charge_period_start, costo DESC
  `);
  console.log(`Filas devueltas: ${q3.length}`);
  if (q3.length > 0) {
    console.log('Muestra primeras 20:');
    console.table(q3.slice(0, 20));
  }

  console.log('\n=== Listado de tag_keys distintos ===\n');
  const qKeys = await fabricQuery<{ tag_key: string; rows_: number }>(`
    SELECT tag_key, COUNT(*) AS rows_
    FROM daily_spend_by_tag
    GROUP BY tag_key
    ORDER BY rows_ DESC
  `);
  console.table(qKeys);
}

main()
  .catch((err) => {
    console.error('\n[validate-daily-spend-by-tag] ERROR:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeFabricPool();
  });
