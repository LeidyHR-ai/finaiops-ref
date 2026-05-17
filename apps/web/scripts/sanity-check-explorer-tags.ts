/**
 * Sanity check del fix de Explorer filter Tags.
 *
 * Antes del fix: filter por Tags devolvía 0 valores (query SQL fallaba con
 * "Invalid column name 'Tags'" porque Tags no es scalar en silver).
 *
 * Después del fix: tag_key y tag_value son dos dimensiones first-class que
 * popular dropdowns con valores reales de monthly_spend_by_tag.
 *
 * Run:
 *   cd apps/web
 *   KV_FINAIOPS_URI=https://kv-finaiops-prod.vault.azure.net \
 *   KV_FABRIC_URI=https://kv-finaiops-prod.vault.azure.net \
 *   pnpm exec tsx scripts/sanity-check-explorer-tags.ts
 */
import { listDimensionValues } from '../src/server/services/explorer-dimensions';
import { closeFabricPool } from '../src/lib/fabric/pool';

async function main() {
  console.log('\n=== tag_key (dropdown de dimensiones) ===\n');
  const keys = await listDimensionValues('tag_key', '');
  console.log(`Devolvió ${keys.length} tag_keys distintos:`);
  console.table(keys.map((k) => ({ tag_key: k })));

  console.log('\n=== tag_value sin scoping (todos mezclados) — primeros 20 ===\n');
  const allValues = await listDimensionValues('tag_value', '');
  console.log(`Devolvió ${allValues.length} tag_values distintos (TOP 200).`);
  console.table(allValues.slice(0, 20).map((v) => ({ tag_value: v })));

  console.log('\n=== tag_value scopeado a tag_key=Application_Service ===\n');
  const scoped = await listDimensionValues('tag_value', '', [
    { column: 'tag_key', values: ['Application_Service'] },
  ]);
  console.log(`Devolvió ${scoped.length} tag_values cuando tag_key=Application_Service:`);
  console.table(scoped.map((v) => ({ application: v })));

  console.log('\n=== Sanity ===');
  const ok = keys.length > 0 && allValues.length > 0 && scoped.length > 0;
  console.log(ok ? '✅ PASS — filter dropdowns populan con datos reales' : '❌ FAIL');
}

main()
  .catch((err) => {
    console.error('ERROR:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeFabricPool();
  });
