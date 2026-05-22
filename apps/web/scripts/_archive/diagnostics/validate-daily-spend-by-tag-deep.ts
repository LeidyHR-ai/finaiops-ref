/**
 * Diagnóstico profundo de `daily_spend_by_tag` — investigar 2 findings:
 *   - tag_key='Application' (canónico asumido por FinAiOps) NO existe en TI724.
 *     ¿Cuál es el verdadero canónico? (Application_Service tiene 650 rows.)
 *   - tag_value='_untagged_' filter no encontró nada. ¿El bucket está en tag_key
 *     o en tag_value?
 */
import { fabricQuery, closeFabricPool } from '../src/lib/fabric/pool';

async function main() {
  console.log('\n=== Estructura del bucket _untagged_ ===\n');
  const q1 = await fabricQuery<{
    tag_key: string;
    tag_value: string;
    rows_: number;
    total_billed: number;
  }>(`
    SELECT tag_key, tag_value, COUNT(*) AS rows_, SUM(billed_cost) AS total_billed
    FROM daily_spend_by_tag
    WHERE tag_key = '_untagged_' OR tag_value = '_untagged_'
    GROUP BY tag_key, tag_value
    ORDER BY rows_ DESC
  `);
  console.table(q1);

  console.log('\n=== Cost per Application_Service (alternativa al canónico asumido) ===\n');
  const q2 = await fabricQuery<{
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
    WHERE tag_key = 'Application_Service'
      AND charge_period_start >= DATEADD(day, -7, GETDATE())
    GROUP BY charge_period_start, tag_value
    ORDER BY charge_period_start DESC, costo DESC
  `);
  console.log(`Filas devueltas: ${q2.length}`);
  if (q2.length > 0) {
    console.log('Muestra primeras 20:');
    console.table(q2.slice(0, 20));
  }

  console.log('\n=== Top 5 tag_keys candidatos a "aplicación" (semánticamente) ===\n');
  const q3 = await fabricQuery<{
    tag_key: string;
    distinct_values: number;
    total_billed: number;
    rows_: number;
  }>(`
    SELECT
      tag_key,
      COUNT(DISTINCT tag_value) AS distinct_values,
      SUM(billed_cost) AS total_billed,
      COUNT(*) AS rows_
    FROM daily_spend_by_tag
    WHERE tag_key IN (
      'Application_Service','applications','Application','Project','project',
      'Proyecto','Client','Cliente','owner','Owner','Propietario'
    )
    GROUP BY tag_key
    ORDER BY total_billed DESC
  `);
  console.table(q3);

  console.log('\n=== ¿Existe LITERALMENTE tag_key="Application"? ===\n');
  const q4 = await fabricQuery<{ tag_key: string; rows_: number }>(`
    SELECT tag_key, COUNT(*) AS rows_
    FROM daily_spend_by_tag
    WHERE tag_key = 'Application'
    GROUP BY tag_key
  `);
  console.log('Resultado (vacío = NO existe):');
  console.table(q4);
}

main()
  .catch((err) => {
    console.error('\n[deep] ERROR:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeFabricPool();
  });
