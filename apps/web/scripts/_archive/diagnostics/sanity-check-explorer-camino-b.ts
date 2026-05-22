/**
 * Sanity check del camino B (2026-05-18) — combinar tag dimensions con dims
 * no-tag usando JSON_VALUE(Tags_json, '$.<tag_key>') contra silver_focus_cost.
 *
 * Pre-requisito: la col Tags_json existe en silver (deployed por la sesión
 * ~/FOCUS/ commit 9608a96).
 *
 * Run:
 *   cd apps/web
 *   KV_FINAIOPS_URI=https://kv-finaiops-prod.vault.azure.net \
 *   KV_FABRIC_URI=https://kv-finaiops-prod.vault.azure.net \
 *   pnpm exec tsx scripts/sanity-check-explorer-camino-b.ts
 */
import { runExplorerQuery } from '../src/server/services/explorer';
import { closeFabricPool } from '../src/lib/fabric/pool';

async function main() {
  const from = new Date('2026-04-18T00:00:00Z');
  const to = new Date('2026-05-18T00:00:00Z');

  console.log('\n=== Caso 1: filter tag_key+tag_value + groupBy x_ResourceGroupName ===\n');
  try {
    const r = await runExplorerQuery({
      from,
      to,
      granularity: 'day',
      metric: 'EffectiveCost',
      groupBy: 'x_ResourceGroupName',
      filters: [
        { column: 'tag_key', values: ['Application_Service'] },
        { column: 'tag_value', values: ['AI-Testing'] },
      ],
    });
    console.log(
      `✅ Query OK. tableUsed=${r.tableUsed}, ${r.rows.length} rows, ${r.categories.length} RGs`,
    );
    if (r.categories.length > 0) {
      console.log('   Primeros 3 RGs:', r.categories.slice(0, 3).join(', '));
    }
  } catch (err) {
    console.log('❌ FAIL:', (err as Error).message);
  }

  console.log('\n=== Caso 2: filter tag_key (sin tag_value) + groupBy x_ResourceGroupName ===\n');
  try {
    const r = await runExplorerQuery({
      from,
      to,
      granularity: 'day',
      metric: 'EffectiveCost',
      groupBy: 'x_ResourceGroupName',
      filters: [{ column: 'tag_key', values: ['Application_Service'] }],
    });
    console.log(
      `✅ Query OK. tableUsed=${r.tableUsed}, ${r.rows.length} rows, ${r.categories.length} RGs`,
    );
    if (r.categories.length > 0) {
      console.log('   Primeros 3 RGs:', r.categories.slice(0, 3).join(', '));
    }
  } catch (err) {
    console.log('❌ FAIL:', (err as Error).message);
  }

  console.log(
    '\n=== Caso 3: groupBy tag_value + filter tag_key + filter ServiceName (mixed) ===\n',
  );
  try {
    const r = await runExplorerQuery({
      from,
      to,
      granularity: 'day',
      metric: 'EffectiveCost',
      groupBy: 'tag_value',
      filters: [
        { column: 'tag_key', values: ['Application_Service'] },
        { column: 'ServiceName', values: ['Virtual Machines'] },
      ],
    });
    console.log(
      `✅ Query OK. tableUsed=${r.tableUsed}, ${r.rows.length} rows, ${r.categories.length} apps`,
    );
    if (r.categories.length > 0) {
      console.log('   Primeras 3 apps:', r.categories.slice(0, 3).join(', '));
    }
  } catch (err) {
    console.log('❌ FAIL:', (err as Error).message);
  }

  console.log('\n=== Caso 4: ruta tag-tables sigue funcionando (regresión) ===\n');
  try {
    const r = await runExplorerQuery({
      from,
      to,
      granularity: 'day',
      metric: 'EffectiveCost',
      groupBy: 'tag_value',
      filters: [{ column: 'tag_key', values: ['Application_Service'] }],
    });
    console.log(
      `✅ Query OK. tableUsed=${r.tableUsed} (debería ser daily_spend_by_tag), ${r.rows.length} rows`,
    );
    if (r.tableUsed !== 'daily_spend_by_tag') {
      console.log('   ⚠️ tableUsed inesperado — ruta tag-table NO se usó');
    }
  } catch (err) {
    console.log('❌ FAIL:', (err as Error).message);
  }

  console.log('\n=== Caso 5: error útil cuando falta tag_key específico ===\n');
  try {
    await runExplorerQuery({
      from,
      to,
      granularity: 'day',
      metric: 'EffectiveCost',
      groupBy: 'tag_value',
      filters: [{ column: 'ServiceName', values: ['Virtual Machines'] }],
    });
    console.log('❌ FAIL — esperaba error pero la query corrió');
  } catch (err) {
    const m = (err as Error).message;
    console.log('✅ Error capturado:');
    console.log('   ', m);
    if (m.includes('Tag — Dimensión') && m.includes('Application_Service')) {
      console.log('   ✅ Mensaje incluye guidance al usuario');
    } else {
      console.log('   ⚠️ Mensaje podría ser más claro');
    }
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
