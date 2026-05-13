# FOCUS 1.0r2 Tier Audit — Blob → Silver → Gold

**Fecha:** 2026-05-12
**Origen:** Investigación read-only ejecutada como subagente durante el brainstorm del Explorer (`2026-05-12-explorer-design.md`).
**Propósito:** Verificar que los datos sean FOCUS 1.0r2 estrictos en todos los tiers ANTES de codear el Explorer encima.

---

## Hallazgos por tier

### Blob (Azure Cost Management export)

- Usa tipo `FocusCost` vía API `2023-07-01-preview`. **No asserción de versión** — confía en que Microsoft emita 1.0r2.
- Trae extensiones Azure (`x_*`) y posiblemente columnas FOCUS 1.1 si Microsoft las incluye.
- **Evidencia:** `~/FOCUS/scripts/setup-cost-management-export.py:105-118`, `~/FOCUS/scripts/backfill-cost-management-exports.py:79-96`.

### Bronze

- **No existe.** El pipeline va directo del blob crudo al normalizador silver.

### Silver (`silver_focus_cost`)

- **Garantizadas: 33 de 43** columnas FOCUS 1.0r2. Si el export omite alguna de estas, el normalizador la backfilea como typed null.
- **NO garantizadas (10 columnas)** — están en silver sólo si Cost Management las trae; si no, ausentes:
  - `ChargeDescription`
  - `ListUnitPrice`, `ContractedUnitPrice`, `ListCost`, `ContractedCost`
  - `ConsumedQuantity`, `PricingQuantity`
  - `BillingCurrency` _(crítico — la app la usa como filtro global)_
  - `BillingPeriodStart`, `BillingPeriodEnd`, `ChargePeriodEnd`
- **Pasa también** las extensiones Azure y columnas FOCUS 1.1 (sin alterarlas).
- **Evidencia:** `~/FOCUS/notebooks/_shared/focus_schema.py:33-65` (backfill list), `~/FOCUS/notebooks/_shared/focus_schema.py:11-20` (casts), líneas 82-151 (normalización).

### Gold (10 tablas)

Por diseño snake_case y agregado. Solo **9 columnas FOCUS** sobreviven en _cualquier_ tabla gold. Para filtrar/agrupar por las 34 restantes, el Explorer DEBE consultar `silver_focus_cost`.

| Tabla gold                                                                                        | Columnas FOCUS preservadas                                                                          | Notas                                                             |
| ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `daily_spend_fact`                                                                                | sub_account_id, region_id, service_name, service_category, charge_category, billing_currency        | + métricas billed/effective_cost                                  |
| `monthly_spend_fact`                                                                              | sub_account_id, service_name, service_category, charge_category, billing_currency, pricing_currency | + métricas                                                        |
| `monthly_spend_by_tag`                                                                            | sub_account_id, billing_currency                                                                    | tag_key/tag_value son derivaciones                                |
| `monthly_invoice`                                                                                 | sub_account_id, invoice_issuer_name                                                                 | **`invoice_id` es FOCUS 1.1, no 1.0r2 → filas con NULL probable** |
| `monthly_marketplace`                                                                             | sub_account_id                                                                                      | `marketplace_*` son extensiones Azure, no FOCUS                   |
| `monthly_commitment`                                                                              | service_category                                                                                    | lee de `silver.commitments` (separada)                            |
| `daily_anomaly_baseline`, `monthly_unit_cost`, `monthly_savings_rate`, `monthly_carbon_per_spend` | métricas derivadas                                                                                  | invenciones internas                                              |

**Evidencia:** `~/FOCUS/notebooks/build_03_build_daily_aggregates.py`, `~/FOCUS/notebooks/build_04_build_monthly_aggregates.py:15-168`, `~/FOCUS/notebooks/build_06_emissions_join.py`.

---

## Discrepancias bloqueantes para el Explorer

1. **`silver_focus_cost` no garantiza 10 columnas que el spec del Explorer asume disponibles** (lista arriba). Si Microsoft omite cualquiera, los dropdowns/agrupaciones que las usen vienen vacías o el query falla.
2. **`monthly_invoice` agrupa por `InvoiceId` (FOCUS 1.1, no 1.0r2)** → `invoice_id` probablemente NULL en todas las filas. Tabla inservible hasta arreglarlo. No se usa en Explorer pero está roto.
3. **`schema.ts` del chat declara `InvoiceId`, `PublisherType`, `PricingCurrency`, `ChargeSubcategory`** como si estuvieran en silver — el LLM va a alucinar queries contra columnas que NO existen. Documentado como deuda parked en spec del Explorer.

---

## Decisión tomada (2026-05-12)

1. **Sesión paralela aparte:** fix de raíz en `~/FOCUS/` para que el backfill silver garantice las 43 columnas FOCUS 1.0r2 (no sólo 33). Es ~1 día de trabajo en `notebooks/_shared/focus_schema.py`. Se hace en sesión propia, no se mezcla con el Explorer.

2. **Explorer en esta sesión:** sigue con el plan tal cual (43 columnas). El fix paralelo cierra la brecha antes de que el Explorer salga a producción. Si el fix se atrasa, las 10 columnas no garantizadas pueden venir vacías — pérdida acotada, no rompe la app.

3. **FOCUS 1.2 upgrade:** agendado como sesión separada futura. Usuario confirmó que Azure Cost Management YA exporta 1.2 — la migración es viable. Scoping pendiente: investigar diferencias 1.0r2 vs 1.2, impacto en silver/gold, impacto en catálogo de 381 use cases (renames como `ProviderName → ServiceProviderName`), plan de migración. No se mezcla con el Explorer.

---

## Próximos pasos

- [ ] Esta sesión: ejecutar plan del Explorer (`docs/superpowers/plans/2026-05-12-explorer.md`) en modo subagent-driven.
- [ ] Sesión paralela: spec + plan del fix FOCUS 1.0r2 estricto en `~/FOCUS/`. Cubre los 10 backfills faltantes y el reseteo de `monthly_invoice`.
- [ ] Sesión futura: scoping del upgrade FOCUS 1.2.
