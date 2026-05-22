/**
 * Sanity check end-to-end del fix de tag_key untagged.
 *
 * Antes del fix: getCoverageByService devolvía coveragePct = 100 y untagged_cost = 0
 * (porque el filtro tag_value = '_untagged_' nunca matcheaba en TI724 prod).
 *
 * Después del fix: debería devolver coverage realista (~96-99% en TI724) y
 * untagged_cost > 0.
 */
import { getCoverageByService } from '../src/lib/fabric/queries/tags';
import { closeFabricPool } from '../src/lib/fabric/pool';

async function main() {
  console.log('\n=== getCoverageByService("Application_Service") ===\n');
  const rows = await getCoverageByService('Application_Service', {});
  console.table(rows);

  const totalTagged = rows.reduce((a, r) => a + Number(r.tagged_cost || 0), 0);
  const totalUntagged = rows.reduce((a, r) => a + Number(r.untagged_cost || 0), 0);
  const total = totalTagged + totalUntagged;
  const overallCoverage = total === 0 ? 0 : (totalTagged / total) * 100;

  console.log('\n=== Resumen ===');
  console.log(`Tagged cost:   $${totalTagged.toFixed(2)}`);
  console.log(`Untagged cost: $${totalUntagged.toFixed(2)}`);
  console.log(`Coverage %:    ${overallCoverage.toFixed(2)}%`);
  console.log(
    `\nFix verification: untagged_cost > 0 → ${totalUntagged > 0 ? '✅ PASS' : '❌ FAIL'}`,
  );
}

main()
  .catch((err) => {
    console.error('ERROR:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeFabricPool();
  });
