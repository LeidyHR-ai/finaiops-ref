// apps/web/src/server/services/tag-quality-metrics.ts
import type { Contract } from '@/lib/tag-quality/contract-types';
import { sanitize, runTagCoverage, type TagCoverageRow } from '@/lib/fabric/queries/tag-coverage';
import { getGovernanceTotals, getKeyPresenceAmount } from '@/lib/fabric/queries/tag-governance';
import { getActiveContract } from '@/server/services/tag-contract';
import { listSubAccounts } from '@/lib/fabric/queries/dimensions';
import { getDetectedTagKeys } from '@/lib/fabric/queries/tags';
import { dateLit, firstOfMonth, firstOfNextMonthInTenantTz } from '@/lib/util/sql-dates';

export interface MetricsByKey {
  key: string;
  isRequired: boolean;
  hasValues: boolean;
  calidad: number | null;
  cobertura: number;
  costMonth: number;
  /** $ where this required key is absent (or empty). 0 for non-required keys. */
  costNoPresent: number;
}

export interface MetricsBySub {
  subId: string;
  subName: string;
  calidad: number | null;
  cobertura: number | null;
  costMonth: number;
}

export interface GovernanceTotals {
  /** $Y — Total mes (BilledCost MTD del tenant, filtrado por sub si aplica). */
  total: number;
  /** $X — bajo gobierno: cost donde TODAS las required keys VÁLIDAS están presentes
   *  con value no-vacío. "Válidas" = required + hasUsableValues. Si una required tiene
   *  defecto (no-values), se EXCLUYE del intersection y aparece en excludedRequiredKeys. */
  governed: number;
  /** $Z — escapa al gobierno: total - governed. Cuando no hay contrato, escaping = total. */
  escaping: number;
  /** Keys required que el contrato declara pero quedaron fuera del cálculo porque
   *  no tienen values usables. La UI usa esto para la footnote "✱ excluyendo {key}". */
  excludedRequiredKeys: string[];
}

export interface TagQualityMetrics {
  calidad: number | null;
  cobertura: number | null;
  bySub: MetricsBySub[];
  byKey: MetricsByKey[];
  warnings: Array<{ key: string; reason: 'no-values' }>;
  /** Key sugerida para pre-seleccionar en el explorador cuando no hay contrato firmado.
   *  Es la key con mayor costo detectada en silver. Null si hay contrato o no hay tags. */
  defaultExplorerKey: string | null;
  /** Wave 2: cifras de gobernanza en $ del mes. Siempre presente (sin contrato:
   *  governed=0, escaping=total). */
  governance: GovernanceTotals;
  /** Wave 2: por cada warning, $ del mes donde esa key tiene PRESENCIA (cualquier value).
   *  Se usa en el banner para cuantificar el costo del defecto. Key del map = w.key. */
  warningMagnitudes: Record<string, number>;
}

interface SubMeta {
  subAccountId: string;
  subAccountName: string;
}

export interface AggregateArgs {
  contract: Contract | null;
  subs: SubMeta[];
  rows: TagCoverageRow[];
}

function hasUsableValues(values: Array<{ name: string | null; isOpenSet: boolean }>): boolean {
  if (values.some((v) => v.isOpenSet)) return true;
  return values.some((v) => v.name !== null && v.name.trim() !== '');
}

export function aggregateMetrics(args: AggregateArgs): TagQualityMetrics {
  if (!args.contract || args.contract.keys.length === 0) {
    return {
      calidad: null,
      cobertura: null,
      bySub: [],
      byKey: [],
      warnings: [],
      defaultExplorerKey: null,
      // Stubs: getTagQualityMetrics() overrides estos con datos reales.
      governance: { total: 0, governed: 0, escaping: 0, excludedRequiredKeys: [] },
      warningMagnitudes: {},
    };
  }
  const { contract, subs, rows } = args;
  const warnings: TagQualityMetrics['warnings'] = [];

  const subName = new Map(subs.map((s) => [s.subAccountId, s.subAccountName]));

  const bySub: MetricsBySub[] = rows.map((r) => {
    const total = Number(r.cost_total) || 0;

    // Solo keys required CON values usables contribuyen a Calidad.
    // Keys required-sin-values quedan fuera del promedio: el SQL hace fallback a
    // canonical=presence (ratio=1.0 trivial) que inflaría el promedio. La cobertura
    // del banner ⚠ ya alerta al usuario que esa key necesita ser reabierta.
    const calidadKeys = contract.keys.filter((k) => k.isRequired && hasUsableValues(k.values));
    const ratios: number[] = [];
    for (const k of calidadKeys) {
      const present = Number(r[`cost_present_${sanitize(k.name)}`]) || 0;
      const canonical = Number(r[`cost_canonical_${sanitize(k.name)}`]) || 0;
      if (present > 0) ratios.push(canonical / present);
    }
    const calidad = ratios.length === 0 ? null : ratios.reduce((a, b) => a + b, 0) / ratios.length;

    const coberturaKeys = contract.keys.filter((k) => k.isRequired && hasUsableValues(k.values));
    const coberturaRatios: number[] = [];
    for (const k of coberturaKeys) {
      const present = Number(r[`cost_present_${sanitize(k.name)}`]) || 0;
      coberturaRatios.push(total === 0 ? 0 : present / total);
    }
    const cobertura =
      coberturaRatios.length === 0
        ? null
        : coberturaRatios.reduce((a, b) => a + b, 0) / coberturaRatios.length;

    return {
      subId: String(r.SubAccountId),
      subName: subName.get(String(r.SubAccountId)) ?? String(r.SubAccountId),
      calidad,
      cobertura,
      costMonth: total,
    };
  });

  const totalCost = bySub.reduce((a, b) => a + b.costMonth, 0);
  const tenantCoberturaKeys = contract.keys.filter(
    (k) => k.isRequired && hasUsableValues(k.values),
  );
  const tenantCoberturaRatios: number[] = [];
  for (const k of tenantCoberturaKeys) {
    const presentTotal = rows.reduce(
      (a, r) => a + (Number(r[`cost_present_${sanitize(k.name)}`]) || 0),
      0,
    );
    tenantCoberturaRatios.push(totalCost === 0 ? 0 : presentTotal / totalCost);
  }
  const cobertura =
    tenantCoberturaRatios.length === 0
      ? null
      : tenantCoberturaRatios.reduce((a, b) => a + b, 0) / tenantCoberturaRatios.length;

  const subsWithCal = bySub.filter((s) => s.calidad !== null);
  const weightedCalSum = subsWithCal.reduce((a, b) => a + (b.calidad as number) * b.costMonth, 0);
  const weightedCalDenom = subsWithCal.reduce((a, b) => a + b.costMonth, 0);
  const calidad = weightedCalDenom === 0 ? null : weightedCalSum / weightedCalDenom;

  const byKey: MetricsByKey[] = contract.keys.map((k) => {
    const presentTotal = rows.reduce(
      (a, r) => a + (Number(r[`cost_present_${sanitize(k.name)}`]) || 0),
      0,
    );
    const canonicalTotal = rows.reduce(
      (a, r) => a + (Number(r[`cost_canonical_${sanitize(k.name)}`]) || 0),
      0,
    );
    const hasValues = hasUsableValues(k.values);
    if (k.isRequired && !hasValues) {
      warnings.push({ key: k.name, reason: 'no-values' });
    }

    // costNoPresent: $ where this key is absent, for rows where the key applies.
    // For non-required keys costNoPresent is always 0 (irrelevant for compliance).
    // For required keys: sum over rows where the key is NOT aflojada for that sub
    // of (cost_total - cost_present_<key>).
    let costNoPresent = 0;
    if (k.isRequired) {
      const aflojadaSubs = new Set(
        contract.subOverrides
          .filter((o) => o.keyName === k.name && o.aflojaRequerida)
          .map((o) => o.subAccountId),
      );
      costNoPresent = rows.reduce((acc, r) => {
        if (aflojadaSubs.has(String(r.SubAccountId))) return acc;
        const total = Number(r.cost_total) || 0;
        const present = Number(r[`cost_present_${sanitize(k.name)}`]) || 0;
        return acc + (total - present);
      }, 0);
    }

    return {
      key: k.name,
      isRequired: k.isRequired,
      hasValues,
      calidad:
        k.isRequired && !hasValues
          ? null
          : presentTotal === 0
            ? null
            : canonicalTotal / presentTotal,
      cobertura: totalCost === 0 ? 0 : presentTotal / totalCost,
      costMonth: presentTotal,
      costNoPresent,
    };
  });

  return {
    calidad,
    cobertura,
    bySub,
    byKey,
    warnings,
    defaultExplorerKey: null,
    // Stubs: getTagQualityMetrics() overrides estos con datos reales.
    governance: { total: 0, governed: 0, escaping: 0, excludedRequiredKeys: [] },
    warningMagnitudes: {},
  };
}

export interface GetTagQualityMetricsOpts {
  /**
   * Filtro multi-sub (consistente con PageControlBar). Vacío o ausente = todas.
   * Aceptamos string[] o readonly string[] para que callers pasen `filters.subs`
   * (que viene de `useGlobalFilters` y es `string[]`) o un literal `as const`.
   */
  subAccountIds?: readonly string[];
}

export async function getTagQualityMetrics(
  tenantId: string,
  opts?: GetTagQualityMetricsOpts,
): Promise<TagQualityMetrics> {
  const [contract, rawSubs] = await Promise.all([getActiveContract(tenantId), listSubAccounts()]);
  const subAccountIds =
    opts?.subAccountIds && opts.subAccountIds.length > 0 ? opts.subAccountIds : undefined;
  const subs = rawSubs.map((r) => ({
    subAccountId: r.sub_account_id,
    subAccountName: r.sub_account_name,
  }));
  const monthStartISO = dateLit(firstOfMonth());
  const monthEndISO = dateLit(firstOfNextMonthInTenantTz());

  if (!contract) {
    // Sin contrato: necesitamos el total del mes para que la pantalla "sin contrato"
    // pueda decir "$Y escapan al gobierno". governed = 0 por definición.
    const [detected, govNoContract] = await Promise.all([
      getDetectedTagKeys({ limit: 1, lookbackDays: 90 }),
      getGovernanceTotals({ requiredKeys: [], monthStartISO, monthEndISO, subAccountIds }),
    ]);
    return {
      calidad: null,
      cobertura: null,
      bySub: [],
      byKey: [],
      warnings: [],
      defaultExplorerKey: detected[0]?.tag_key ?? null,
      governance: {
        total: govNoContract.total,
        governed: 0,
        escaping: govNoContract.total,
        excludedRequiredKeys: [],
      },
      warningMagnitudes: {},
    };
  }

  // Con contrato: determinamos las required keys VÁLIDAS (con values usables)
  // ANTES de la query — el intersection del Hero excluye keys con defecto.
  const validRequiredKeys = contract.keys
    .filter((k) => k.isRequired && hasUsableValues(k.values))
    .map((k) => k.name);
  const excludedRequiredKeys = contract.keys
    .filter((k) => k.isRequired && !hasUsableValues(k.values))
    .map((k) => k.name);

  const [rows, govWithContract] = await Promise.all([
    runTagCoverage({
      contractKeys: contract.keys.map((k) => ({ name: k.name, isRequired: k.isRequired })),
      canonicalValues: contract.keys.flatMap((k) =>
        k.values
          .filter((v) => v.name !== null && v.name.trim() !== '')
          .map((v) => ({ keyName: k.name, valueName: v.name as string })),
      ),
      subOverrides: contract.subOverrides.map((o) => ({
        subAccountId: o.subAccountId,
        keyName: o.keyName,
        aflojaRequerida: o.aflojaRequerida,
      })),
      monthStartISO,
      monthEndISO,
      subAccountIds,
    }),
    getGovernanceTotals({
      requiredKeys: validRequiredKeys,
      monthStartISO,
      monthEndISO,
      subAccountIds,
    }),
  ]);

  const aggregated = aggregateMetrics({ contract, subs, rows });

  // Por cada warning, fetch del costo donde ESA key tiene presencia (cualquier value).
  // En paralelo para no acumular RTT.
  const warningKeys = aggregated.warnings.map((w) => w.key);
  const magnitudes = await Promise.all(
    warningKeys.map((key) =>
      getKeyPresenceAmount({ key, monthStartISO, monthEndISO, subAccountIds }),
    ),
  );
  const warningMagnitudes: Record<string, number> = {};
  warningKeys.forEach((key, idx) => {
    warningMagnitudes[key] = magnitudes[idx] ?? 0;
  });

  return {
    ...aggregated,
    governance: {
      total: govWithContract.total,
      governed: govWithContract.governed,
      escaping: govWithContract.total - govWithContract.governed,
      excludedRequiredKeys,
    },
    warningMagnitudes,
  };
}
