/**
 * Verifica la composición real de `silver_focus_cost` en Fabric.
 *
 * Útil para:
 *   - Validar que un nuevo deploy del pipeline FOCUS no rompió columnas
 *   - Auditar qué tan lejos está silver de FOCUS strict (1.0r2 vs 1.2)
 *   - Sanity check antes de tocar `apps/web/src/lib/anthropic/prompts/schema.ts`
 *
 * Uso (requiere `az login` reciente al tenant TI724):
 *   cd apps/web
 *   KV_FINAIOPS_URI=https://kv-finaiops-prod.vault.azure.net \
 *   KV_FABRIC_URI=https://kv-finaiops-prod.vault.azure.net \
 *   pnpm exec tsx scripts/verify-silver-schema.ts
 */
import { fabricQuery, closeFabricPool } from '../src/lib/fabric/pool';

interface ColumnRow {
  COLUMN_NAME: string;
  DATA_TYPE: string;
  IS_NULLABLE: string;
}

const FOCUS_1_0_R2_STANDARD = new Set([
  'AvailabilityZone',
  'BilledCost',
  'BillingAccountId',
  'BillingAccountName',
  'BillingAccountType',
  'BillingCurrency',
  'BillingPeriodEnd',
  'BillingPeriodStart',
  'ChargeCategory',
  'ChargeClass',
  'ChargeDescription',
  'ChargeFrequency',
  'ChargePeriodEnd',
  'ChargePeriodStart',
  'CommitmentDiscountCategory',
  'CommitmentDiscountId',
  'CommitmentDiscountName',
  'CommitmentDiscountStatus',
  'CommitmentDiscountType',
  'ConsumedQuantity',
  'ConsumedUnit',
  'ContractedCost',
  'ContractedUnitPrice',
  'EffectiveCost',
  'InvoiceIssuerName',
  'ListCost',
  'ListUnitPrice',
  'PricingCategory',
  'PricingQuantity',
  'PricingUnit',
  'ProviderName',
  'PublisherName',
  'RegionId',
  'RegionName',
  'ResourceId',
  'ResourceName',
  'ResourceType',
  'ServiceCategory',
  'ServiceName',
  'SkuId',
  'SkuPriceId',
  'SubAccountId',
  'SubAccountName',
  'SubAccountType',
  'Tags',
]);

const FOCUS_POST_1_0_R2 = new Set([
  'InvoiceId',
  'PricingCurrency',
  'PublisherType',
  'MarketplacePublisher',
  'MarketplaceOffer',
  'CapacityReservationId',
  'CapacityReservationStatus',
  'ChargeSubcategory',
]);

const TAGS_BY_DESIGN_MISSING = 'Tags';

// Tags_json deployado por sesión paralela ~/FOCUS/ (commit 9608a96, 2026-05-18).
// Es una col extension (no FOCUS standard) que serializa Tags MapType a JSON
// string para ser queryable desde T-SQL. Camino B del Explorer y la query
// nueva de coverage by service (lib/fabric/queries/tags.ts:getCoverageByService)
// dependen de esta col — si rollback del pipeline o cambio de schema, ambas
// features fallan. Por eso el verifier la marca como REQUIRED.
const TAGS_JSON_REQUIRED = 'Tags_json';

async function main() {
  const rows = await fabricQuery<ColumnRow>(
    `SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_NAME = 'silver_focus_cost'
     ORDER BY ORDINAL_POSITION`,
  );

  const present = new Set(rows.map((r) => r.COLUMN_NAME));
  const focusStandardPresent = [...FOCUS_1_0_R2_STANDARD].filter((c) => present.has(c));
  const focusStandardMissing = [...FOCUS_1_0_R2_STANDARD].filter((c) => !present.has(c));
  const azureExtensions = rows
    .filter((r) => r.COLUMN_NAME.startsWith('x_'))
    .map((r) => r.COLUMN_NAME);
  const post1_0r2 = [...present].filter((c) => FOCUS_POST_1_0_R2.has(c));
  const unclassified = [...present].filter(
    (c) => !FOCUS_1_0_R2_STANDARD.has(c) && !FOCUS_POST_1_0_R2.has(c) && !c.startsWith('x_'),
  );

  console.log(`\nsilver_focus_cost — ${rows.length} columnas totales\n`);

  console.log(
    `FOCUS 1.0r2 standard:    ${focusStandardPresent.length}/${FOCUS_1_0_R2_STANDARD.size} presentes`,
  );
  for (const missing of focusStandardMissing) {
    const note =
      missing === TAGS_BY_DESIGN_MISSING
        ? '  (by design — vive en monthly_spend_by_tag)'
        : '  ⚠ FALTA';
    console.log(`  - ${missing}${note}`);
  }

  console.log(`\nFOCUS post-1.0r2 (1.2):  ${post1_0r2.length} columnas extra`);
  post1_0r2.forEach((c) => console.log(`  + ${c}`));

  console.log(`\nExtensiones Azure (x_*): ${azureExtensions.length} columnas`);
  console.log(
    `  (${azureExtensions.slice(0, 4).join(', ')}, ... +${azureExtensions.length - 4} más)`,
  );

  if (unclassified.length > 0) {
    console.log(`\n⚠ Sin clasificar (${unclassified.length}):`);
    unclassified.forEach((c) => console.log(`  ? ${c}`));
  }

  const tagsJsonPresent = present.has(TAGS_JSON_REQUIRED);
  console.log(
    `\nContrato runtime: ${TAGS_JSON_REQUIRED} ${tagsJsonPresent ? '✓ presente' : '✗ FALTA (rompe Explorer camino B y Tag Quality coverage)'}`,
  );

  await closeFabricPool();
  if (!tagsJsonPresent) {
    process.exitCode = 1;
  }
}

main().catch((e) => {
  console.error('ERROR:', e);
  process.exit(1);
});
