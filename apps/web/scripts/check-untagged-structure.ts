/**
 * Verificar estructura del bucket `_untagged_` en ambas tablas
 * (daily_spend_by_tag y monthly_spend_by_tag) antes de modificar filtros.
 */
import { fabricQuery, closeFabricPool } from '../src/lib/fabric/pool';

async function main() {
  console.log('\n=== daily_spend_by_tag: estructura _untagged_ ===\n');
  const d = await fabricQuery<{
    tag_key: string;
    tag_value: string;
    rows_: number;
  }>(`
    SELECT tag_key, tag_value, COUNT(*) AS rows_
    FROM daily_spend_by_tag
    WHERE tag_key = '_untagged_' OR tag_value = '_untagged_'
    GROUP BY tag_key, tag_value
    ORDER BY rows_ DESC
  `);
  console.table(d);

  console.log('\n=== monthly_spend_by_tag: estructura _untagged_ ===\n');
  const m = await fabricQuery<{
    tag_key: string;
    tag_value: string;
    rows_: number;
  }>(`
    SELECT tag_key, tag_value, COUNT(*) AS rows_
    FROM monthly_spend_by_tag
    WHERE tag_key = '_untagged_' OR tag_value = '_untagged_'
    GROUP BY tag_key, tag_value
    ORDER BY rows_ DESC
  `);
  console.table(m);

  console.log('\n=== monthly_spend_by_tag: top 10 tag_keys (sanity) ===\n');
  const mTop = await fabricQuery<{ tag_key: string; rows_: number }>(`
    SELECT TOP 10 tag_key, COUNT(*) AS rows_
    FROM monthly_spend_by_tag
    GROUP BY tag_key
    ORDER BY rows_ DESC
  `);
  console.table(mTop);
}

main()
  .catch((err) => {
    console.error('ERROR:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeFabricPool();
  });
