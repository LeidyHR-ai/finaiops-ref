/**
 * Sanity check del JOIN tag-table ← silver para resolver SubAccountName.
 *
 * Antes: filter tag + groupBy SubAccountName → error claro "no compatible".
 * Después (camino b — JOIN selectivo): SubAccountName ahora se resuelve via
 * LEFT JOIN con silver. El query devuelve nombres de subscription reales.
 *
 * Run:
 *   cd apps/web
 *   KV_FINAIOPS_URI=https://kv-finaiops-prod.vault.azure.net \
 *   KV_FABRIC_URI=https://kv-finaiops-prod.vault.azure.net \
 *   pnpm exec tsx scripts/sanity-check-explorer-tag-subname.ts
 */
import { runExplorerQuery } from '../src/server/services/explorer';
import { closeFabricPool } from '../src/lib/fabric/pool';

async function main() {
  console.log('\n=== Caso: tag_key filter + groupBy SubAccountName ===\n');
  try {
    const r = await runExplorerQuery({
      from: new Date('2026-04-12T00:00:00Z'),
      to: new Date('2026-05-12T00:00:00Z'),
      granularity: 'day',
      metric: 'EffectiveCost',
      groupBy: 'SubAccountName',
      filters: [{ column: 'tag_key', values: ['Application_Service'] }],
    });
    console.log(
      `✅ Query OK. tableUsed=${r.tableUsed}, ${r.rows.length} rows, ${r.categories.length} subscriptions`,
    );
    console.log('Top categories (subscription names):');
    for (const c of r.categories.slice(0, 10)) console.log(`  - ${c}`);
  } catch (err) {
    console.log('❌ FAIL:', (err as Error).message);
  }

  console.log('\n=== Caso: filter SubAccountName=específica + groupBy tag_value ===\n');
  try {
    const r = await runExplorerQuery({
      from: new Date('2026-04-12T00:00:00Z'),
      to: new Date('2026-05-12T00:00:00Z'),
      granularity: 'day',
      metric: 'EffectiveCost',
      groupBy: 'tag_value',
      filters: [
        { column: 'tag_key', values: ['Application_Service'] },
        { column: 'SubAccountName', values: ['Free Trial'] }, // si no existe, devuelve 0 — esperado
      ],
    });
    console.log(
      `✅ Query OK. tableUsed=${r.tableUsed}, ${r.rows.length} rows, ${r.categories.length} apps`,
    );
    if (r.categories.length > 0) {
      console.log('Apps en esta subscription:', r.categories.slice(0, 10).join(', '));
    } else {
      console.log(
        '(No filas — esa SubAccountName probablemente no existe en datos de los últimos 30 días)',
      );
    }
  } catch (err) {
    console.log('❌ FAIL:', (err as Error).message);
  }

  console.log('\n=== Caso negativo (no cambia): tag_value + ServiceName sigue rechazado ===\n');
  try {
    await runExplorerQuery({
      from: new Date('2026-04-12T00:00:00Z'),
      to: new Date('2026-05-12T00:00:00Z'),
      granularity: 'day',
      metric: 'EffectiveCost',
      groupBy: 'tag_value',
      filters: [{ column: 'ServiceName', values: ['Compute'] }],
    });
    console.log('❌ FAIL — esperaba error');
  } catch (err) {
    const msg = (err as Error).message;
    console.log('✅ Error claro (esperado):');
    console.log('   ', msg.slice(0, 200), '...');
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
