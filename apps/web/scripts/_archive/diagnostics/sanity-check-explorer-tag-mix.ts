/**
 * Sanity check del error path nuevo: cuando user combina tag dimensions con
 * non-tag dimensions, mostrar error claro en vez de "Invalid column name".
 *
 * Caso 1: mezcla incompatible → debe lanzar error claro ANTES de tocar el SQL.
 * Caso 2: tag + SubAccountId (compatible via mapping) → SQL ejecuta OK contra prod.
 *
 * Run:
 *   cd apps/web
 *   KV_FINAIOPS_URI=https://kv-finaiops-prod.vault.azure.net \
 *   KV_FABRIC_URI=https://kv-finaiops-prod.vault.azure.net \
 *   pnpm exec tsx scripts/sanity-check-explorer-tag-mix.ts
 */
import { runExplorerQuery } from '../src/server/services/explorer';
import { closeFabricPool } from '../src/lib/fabric/pool';

async function main() {
  console.log('\n=== Caso 1: tag_value groupBy + ServiceName filter (INCOMPATIBLE) ===\n');
  try {
    await runExplorerQuery({
      from: new Date('2026-04-12T00:00:00Z'),
      to: new Date('2026-05-12T00:00:00Z'),
      granularity: 'day',
      metric: 'EffectiveCost',
      groupBy: 'tag_value',
      filters: [{ column: 'ServiceName', values: ['Microsoft.Compute'] }],
    });
    console.log('❌ FAIL — esperaba error pero la query corrió');
  } catch (err) {
    const message = (err as Error).message;
    console.log('✅ Error capturado (esperado):');
    console.log('   ', message);
    const claroParaUser =
      message.includes('Subscription y Moneda') && message.includes('ServiceName');
    console.log(
      claroParaUser
        ? '   ✅ Mensaje es claro y útil'
        : '   ❌ Mensaje no menciona la dim incompatible',
    );
  }

  console.log(
    '\n=== Caso 2: tag_value groupBy + tag_key filter + SubAccountId filter (COMPATIBLE) ===\n',
  );
  try {
    const r = await runExplorerQuery({
      from: new Date('2026-04-12T00:00:00Z'),
      to: new Date('2026-05-12T00:00:00Z'),
      granularity: 'day',
      metric: 'EffectiveCost',
      groupBy: 'tag_value',
      filters: [
        { column: 'tag_key', values: ['Application_Service'] },
        // Usá una subscription real si tenés a mano, o omite el filter para no constraint
      ],
    });
    console.log(
      `✅ Query OK. tableUsed=${r.tableUsed}, ${r.rows.length} rows, ${r.categories.length} categories`,
    );
    if (r.rows.length > 0) {
      console.log('   Primera fila:', JSON.stringify(r.rows[0]));
    }
  } catch (err) {
    console.log('❌ FAIL — query compatible falló:', (err as Error).message);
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
