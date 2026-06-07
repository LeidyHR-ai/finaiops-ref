import { fabricQuery } from '../pool';
import { isKeyPresentNonEmptyExpr } from './tag-json';
import { escapeSqlString } from '@/lib/util/sql-strings';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface GovernanceTotalsArgs {
  requiredKeys: string[];
  monthStartISO: string;
  monthEndISO: string;
  /**
   * Filtro multi-sub (consistente con PageControlBar + filters.subs del resto
   * de la app). Vacío o ausente = todas las subs. Si querés filtrar a una
   * sola, pasá `[id]`.
   */
  subAccountIds?: readonly string[];
}

export interface GovernanceTotalsRow {
  total: number;
  governed: number;
}

function validateDates(start: string, end: string): void {
  if (!ISO_DATE_RE.test(start)) {
    throw new Error(`monthStartISO debe ser YYYY-MM-DD, recibido: ${start}`);
  }
  if (!ISO_DATE_RE.test(end)) {
    throw new Error(`monthEndISO debe ser YYYY-MM-DD, recibido: ${end}`);
  }
}

/**
 * Construye el fragmento ` AND s.SubAccountId IN (...)` o '' si no hay filtro.
 * Cada id pasa por escapeSqlString antes de concatenar.
 */
function buildSubInClause(ids: readonly string[] | undefined): string {
  if (!ids || ids.length === 0) return '';
  const escaped = ids.map((id) => `'${escapeSqlString(id)}'`).join(',');
  return ` AND s.SubAccountId IN (${escaped})`;
}

export function buildGovernanceTotalsQuery(args: GovernanceTotalsArgs): string {
  validateDates(args.monthStartISO, args.monthEndISO);
  args.requiredKeys.forEach((k) => isKeyPresentNonEmptyExpr(k));

  const subFilter = buildSubInClause(args.subAccountIds);

  if (args.requiredKeys.length === 0) {
    return `
SELECT
  SUM(BilledCost) AS total,
  CAST(0 AS FLOAT) AS governed
FROM silver_focus_cost s
WHERE s.ChargePeriodStart >= '${args.monthStartISO}' AND s.ChargePeriodStart < '${args.monthEndISO}'${subFilter}
`.trim();
  }

  const allPresent = args.requiredKeys.map((k) => isKeyPresentNonEmptyExpr(k)).join(' AND ');
  return `
SELECT
  SUM(BilledCost) AS total,
  SUM(CASE WHEN (${allPresent}) THEN BilledCost ELSE 0 END) AS governed
FROM silver_focus_cost s
WHERE s.ChargePeriodStart >= '${args.monthStartISO}' AND s.ChargePeriodStart < '${args.monthEndISO}'${subFilter}
`.trim();
}

export async function getGovernanceTotals(
  args: GovernanceTotalsArgs,
): Promise<GovernanceTotalsRow> {
  const sql = buildGovernanceTotalsQuery(args);
  const rows = await fabricQuery<{ total: number | null; governed: number | null }>(sql);
  const first = rows[0];
  return {
    total: Number(first?.total) || 0,
    governed: Number(first?.governed) || 0,
  };
}

export interface KeyPresenceAmountArgs {
  key: string;
  monthStartISO: string;
  monthEndISO: string;
  /** Multi-sub filter — vacío o ausente = todas. */
  subAccountIds?: readonly string[];
}

export function buildKeyPresenceAmountQuery(args: KeyPresenceAmountArgs): string {
  validateDates(args.monthStartISO, args.monthEndISO);
  const presenceExpr = isKeyPresentNonEmptyExpr(args.key);

  const subFilter = buildSubInClause(args.subAccountIds);

  return `
SELECT
  SUM(CASE WHEN ${presenceExpr} THEN BilledCost ELSE 0 END) AS amount
FROM silver_focus_cost s
WHERE s.ChargePeriodStart >= '${args.monthStartISO}' AND s.ChargePeriodStart < '${args.monthEndISO}'${subFilter}
`.trim();
}

export async function getKeyPresenceAmount(args: KeyPresenceAmountArgs): Promise<number> {
  const sql = buildKeyPresenceAmountQuery(args);
  const rows = await fabricQuery<{ amount: number | null }>(sql);
  return Number(rows[0]?.amount) || 0;
}

// ============================================================================
// Sprint 2.5 (M19) — counterfactual "$ no-gobernado por una excepción"
// ----------------------------------------------------------------------------
// Computes the $ del mes para una sub específica donde TODAS las required
// keys "otras" están presentes Y la key target (la que se va a exceptuar)
// está AUSENTE. Esa cifra es el $ que la excepción dejaría de gobernar.
//
// Fórmula ESTRICTA (A-M19-A): el recurso ya cumple el resto del contrato
// salvo por la key target. Si la sub no tiene gasto que cumple "otras AND
// NOT target", la cifra es $0 — "Sin impacto este mes".
// ============================================================================

export interface OverrideCounterfactualArgs {
  subAccountId: string;
  exemptKey: string;
  otherRequiredKeys: string[];
  monthStartISO: string;
  monthEndISO: string;
}

export function buildOverrideCounterfactualQuery(args: OverrideCounterfactualArgs): string {
  validateDates(args.monthStartISO, args.monthEndISO);
  // Cada key debe pasar el guard SQL antes de interpolar — `isKeyPresentNonEmptyExpr`
  // hace `assertTagKeySafe()` por dentro. Esto cubre `exemptKey` y cada
  // `otherRequiredKey` simultáneamente.
  const exemptPresence = isKeyPresentNonEmptyExpr(args.exemptKey);
  const exemptAbsent = `NOT (${exemptPresence})`;

  // Si solo hay una required y es la exceptuada, la condición colapsa al solo
  // NOT(presencia exempt). Sin el AND vacío que produciría SQL inválido.
  const condition =
    args.otherRequiredKeys.length === 0
      ? exemptAbsent
      : `${exemptAbsent} AND (${args.otherRequiredKeys
          .map((k) => isKeyPresentNonEmptyExpr(k))
          .join(' AND ')})`;

  return `
SELECT
  SUM(CASE WHEN ${condition} THEN BilledCost ELSE 0 END) AS delta
FROM silver_focus_cost s
WHERE s.ChargePeriodStart >= '${args.monthStartISO}' AND s.ChargePeriodStart < '${args.monthEndISO}'
  AND s.SubAccountId = '${escapeSqlString(args.subAccountId)}'
`.trim();
}

export async function getOverrideCounterfactual(args: OverrideCounterfactualArgs): Promise<number> {
  const sql = buildOverrideCounterfactualQuery(args);
  const rows = await fabricQuery<{ delta: number | null }>(sql);
  return Number(rows[0]?.delta) || 0;
}
