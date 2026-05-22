/**
 * Exploración empírica: ¿La columna `Tags` (MapType) de `silver_focus_cost`
 * es queryable desde el SQL endpoint de Fabric (T-SQL)?
 *
 * Contexto: una memoria del proyecto de hace ~6 meses afirma que NO, y por eso
 * el pipeline ~/FOCUS materializa `monthly_spend_by_tag` y `daily_spend_by_tag`.
 * Este script revalida la afirmación contra la versión actual de Fabric, sin
 * tocar código del producto.
 *
 * SOLO lectura. Ventana de 7 días. SELECT TOP N. Cada paso se ejecuta con
 * try/catch y se mide el tiempo. Al final se imprime un resumen JSON-like
 * apto para pegar como apéndice del brief.
 *
 * Run:
 *   cd apps/web
 *   KV_FINAIOPS_URI=https://kv-finaiops-prod.vault.azure.net \
 *   KV_FABRIC_URI=https://kv-finaiops-prod.vault.azure.net \
 *   pnpm exec tsx scripts/explore-tags-maptype.ts
 */
import { fabricQuery, closeFabricPool } from '../src/lib/fabric/pool';

interface StepResult {
  step: string;
  query: string;
  ok: boolean;
  ms: number;
  rows?: number;
  sample?: unknown;
  error?: string;
}

async function run(step: string, query: string): Promise<StepResult> {
  const t0 = Date.now();
  try {
    const rows = await fabricQuery<Record<string, unknown>>(query);
    const ms = Date.now() - t0;
    return {
      step,
      query: query.trim(),
      ok: true,
      ms,
      rows: rows.length,
      sample: rows.slice(0, 3),
    };
  } catch (err) {
    const ms = Date.now() - t0;
    return {
      step,
      query: query.trim(),
      ok: false,
      ms,
      error: (err as Error).message,
    };
  }
}

function header(text: string) {
  console.log(`\n${'='.repeat(72)}`);
  console.log(text);
  console.log('='.repeat(72));
}

function printResult(r: StepResult) {
  const status = r.ok ? '✅ OK ' : '❌ FAIL';
  console.log(`\n--- [${r.step}] ${status} (${r.ms}ms) ---`);
  console.log(`SQL:\n${r.query}`);
  if (r.ok) {
    console.log(`Rows: ${r.rows}`);
    console.log(`Sample: ${JSON.stringify(r.sample, null, 2)}`);
  } else {
    console.log(`Error: ${r.error}`);
  }
}

async function main() {
  header('Exploración Tags MapType — silver_focus_cost @ ws-finaiops-prod');
  console.log(`Ventana: últimos 7 días desde GETDATE() (UTC del SQL endpoint).`);

  const results: StepResult[] = [];

  // -----------------------------------------------------------------
  // FASE 0 — Catalog inspection (¿Tags aparece en el schema?)
  // -----------------------------------------------------------------
  results.push(
    await run(
      '0a · INFORMATION_SCHEMA columnas con "tag"',
      `SELECT COLUMN_NAME, DATA_TYPE, CHARACTER_MAXIMUM_LENGTH, IS_NULLABLE
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_NAME = 'silver_focus_cost'
         AND LOWER(COLUMN_NAME) LIKE '%tag%'
       ORDER BY ORDINAL_POSITION`,
    ),
  );

  results.push(
    await run(
      '0b · INFORMATION_SCHEMA columna Tags exacta',
      `SELECT COLUMN_NAME, DATA_TYPE, CHARACTER_MAXIMUM_LENGTH, IS_NULLABLE
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_NAME = 'silver_focus_cost' AND COLUMN_NAME = 'Tags'`,
    ),
  );

  results.push(
    await run(
      '0c · sys.columns (catalog system) — Tags',
      `SELECT c.name AS column_name, t.name AS type_name, c.max_length, c.is_nullable
       FROM sys.columns c
       JOIN sys.types t ON c.user_type_id = t.user_type_id
       WHERE c.object_id = OBJECT_ID('silver_focus_cost')
         AND LOWER(c.name) LIKE '%tag%'`,
    ),
  );

  results.push(
    await run(
      '0d · INFORMATION_SCHEMA.TABLES (¿hay tablas/views auxiliares "tag"?)',
      `SELECT TABLE_NAME, TABLE_TYPE
       FROM INFORMATION_SCHEMA.TABLES
       WHERE LOWER(TABLE_NAME) LIKE '%tag%' OR LOWER(TABLE_NAME) LIKE '%silver%'
       ORDER BY TABLE_NAME`,
    ),
  );

  // -----------------------------------------------------------------
  // FASE 1 — Patrón 1: Tags como columna directa
  // -----------------------------------------------------------------
  results.push(
    await run(
      '1 · SELECT TOP 10 Tags directo',
      `SELECT TOP 10 Tags
       FROM silver_focus_cost
       WHERE ChargePeriodStart >= DATEADD(day, -7, GETDATE())`,
    ),
  );

  results.push(
    await run(
      '1b · SELECT TOP 10 [Tags] entre brackets',
      `SELECT TOP 10 [Tags]
       FROM silver_focus_cost
       WHERE ChargePeriodStart >= DATEADD(day, -7, GETDATE())`,
    ),
  );

  results.push(
    await run(
      '1c · SELECT TOP 10 s.Tags con alias + schema dbo',
      `SELECT TOP 10 s.Tags
       FROM dbo.silver_focus_cost s
       WHERE s.ChargePeriodStart >= DATEADD(day, -7, GETDATE())`,
    ),
  );

  // -----------------------------------------------------------------
  // FASE 2 — Patrón 2: JSON_VALUE / OPENJSON (si Tags está serializado como JSON)
  // -----------------------------------------------------------------
  results.push(
    await run(
      '2a · JSON_VALUE(Tags, "$.Application_Service")',
      `SELECT TOP 10
         JSON_VALUE(Tags, '$.Application_Service') AS app_service,
         BilledCost
       FROM silver_focus_cost
       WHERE ChargePeriodStart >= DATEADD(day, -7, GETDATE())`,
    ),
  );

  results.push(
    await run(
      '2b · OPENJSON(Tags) CROSS APPLY',
      `SELECT TOP 10 t.[key] AS tag_key, t.[value] AS tag_value, s.BilledCost
       FROM silver_focus_cost s
       CROSS APPLY OPENJSON(s.Tags) t
       WHERE s.ChargePeriodStart >= DATEADD(day, -7, GETDATE())`,
    ),
  );

  // -----------------------------------------------------------------
  // FASE 3 — Patrón 3: CAST/CONVERT a string
  // -----------------------------------------------------------------
  results.push(
    await run(
      '3a · CAST(Tags AS NVARCHAR(MAX))',
      `SELECT TOP 10 CAST(Tags AS NVARCHAR(MAX)) AS tags_str
       FROM silver_focus_cost
       WHERE ChargePeriodStart >= DATEADD(day, -7, GETDATE())`,
    ),
  );

  results.push(
    await run(
      '3b · CONVERT(NVARCHAR(MAX), Tags)',
      `SELECT TOP 10 CONVERT(NVARCHAR(MAX), Tags) AS tags_str
       FROM silver_focus_cost
       WHERE ChargePeriodStart >= DATEADD(day, -7, GETDATE())`,
    ),
  );

  // -----------------------------------------------------------------
  // FASE 4 — SELECT * (¿qué columnas surface el endpoint en runtime?)
  // -----------------------------------------------------------------
  results.push(
    await run(
      '4 · SELECT TOP 1 * (sondeo runtime)',
      `SELECT TOP 1 *
       FROM silver_focus_cost
       WHERE ChargePeriodStart >= DATEADD(day, -7, GETDATE())`,
    ),
  );

  // -----------------------------------------------------------------
  // FASE 5 — Si algún patrón surface Tags, prueba de performance
  //          (groupBy a un tag específico sobre 7 días)
  // -----------------------------------------------------------------
  results.push(
    await run(
      '5a · PERF: GROUP BY JSON_VALUE(Tags, "$.Application_Service") sobre 7 días',
      `SELECT
         JSON_VALUE(Tags, '$.Application_Service') AS app_service,
         SUM(EffectiveCost) AS cost
       FROM silver_focus_cost
       WHERE ChargePeriodStart >= DATEADD(day, -7, GETDATE())
       GROUP BY JSON_VALUE(Tags, '$.Application_Service')
       ORDER BY cost DESC`,
    ),
  );

  results.push(
    await run(
      '5b · PERF: GROUP BY [key],[value] vía OPENJSON sobre 7 días',
      `SELECT t.[key] AS tag_key, t.[value] AS tag_value, SUM(s.EffectiveCost) AS cost
       FROM silver_focus_cost s
       CROSS APPLY OPENJSON(s.Tags) t
       WHERE s.ChargePeriodStart >= DATEADD(day, -7, GETDATE())
       GROUP BY t.[key], t.[value]
       ORDER BY cost DESC`,
    ),
  );

  // -----------------------------------------------------------------
  // FASE 6 — Camino B Explorer: combinar Tag con dim no-tag (ServiceName)
  //          sin pasar por tag tables pivoteadas
  // -----------------------------------------------------------------
  results.push(
    await run(
      '6 · CAMINO B: JSON_VALUE + ServiceName combinados en una sola query',
      `SELECT TOP 50
         JSON_VALUE(Tags, '$.Application_Service') AS app_service,
         ServiceName,
         SUM(EffectiveCost) AS cost
       FROM silver_focus_cost
       WHERE ChargePeriodStart >= DATEADD(day, -7, GETDATE())
       GROUP BY JSON_VALUE(Tags, '$.Application_Service'), ServiceName
       ORDER BY cost DESC`,
    ),
  );

  // -----------------------------------------------------------------
  // Print results
  // -----------------------------------------------------------------
  header('Resultados — paso por paso');
  results.forEach(printResult);

  header('Tabla resumen');
  console.log(
    results
      .map(
        (r) =>
          `${r.ok ? '✅' : '❌'}  ${r.ms.toString().padStart(6)}ms  ${r.step}` +
          (r.ok ? `  → ${r.rows} rows` : `  → ${(r.error ?? '').slice(0, 90)}`),
      )
      .join('\n'),
  );

  await closeFabricPool();
}

main().catch(async (e) => {
  console.error('FATAL:', e);
  await closeFabricPool().catch(() => undefined);
  process.exit(1);
});
