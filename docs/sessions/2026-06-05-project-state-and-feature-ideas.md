# Project state and feature ideas — 2026-06-05

> Meta-revisión del proyecto FinAiOps. Síntesis de estado real + decisiones cerradas + deuda activa + next steps en pipeline + 13 ideas de features nuevas + respuestas a 5 preguntas decisivas. NO es un plan; es un mapa para priorizar.

**Branch:** `docs/project-state-and-feature-ideas-2026-06-05` (sin push). Mergear o descartar es decisión del usuario.

---

## Resumen ejecutivo

- **Producto live y estable** en producción desde 2026-05-11; 20/20 últimos deploys verde; 37 archivos de test, ~303 passed post-Plan 2.8.
- **Cliente actual TI724 funcionando**, pero el feature flagship (Analítica de Tags) tiene una **regresión abierta no documentada en STATE.md** (Plan 2.8 evolution) y el headline del módulo "miente" por bug del contrato v1 firmado.
- **2 clientes nuevos firmados** y **licenciamiento pronto** decididos en esta sesión — multi-tenant Fase 1 deja de ser roadmap futuro y pasa a ser bloqueante comercial inmediato.
- La **tesis comercial (unit economics)** queda priorizada DESPUÉS del cierre de Tag Quality (Plan 2.8 Calidad + Plans 3-8).
- **Tensión real a resolver**: continuidad Tag Quality + multi-tenant comercial + licenciamiento no caben en el mismo sprint sin secuenciación explícita.

---

## Sección 1 — Estado del proyecto

### Lo que funciona en producción (rock solid)

1. Pipeline de datos: orchestrator Fabric `dp_focus_export_trigger` dispara los 7 daily MTD + ejecuta `dp_post_hub` dos veces al día (06+10 UTC). D-1 a las 6 AM Colombia ~95%. Schedule legacy 01 UTC disabled — no hay ventana de silver stale.
2. Auth + alias corporativo: Azure AD App + allowlist + `finance.ti724.com` con managed cert auto-renew.
3. Stack de datos: `silver_focus_cost` con 104 cols validadas + 7 tablas gold (incl. `dim_sub_account` que evita scans full-history).
4. CI/CD: **20/20 últimos deploys verde** (junio). Push a `main` → ~4-5 min en prod.
5. Tests: 37 archivos vitest, baseline ~303 passed post-Plan 2.8. 0 tests skipped.

### Lo frágil (riesgo activo)

6. **Regresión Plan 2.8 evolution abierta**: `/tag-quality/coverage?view=evolution` crashea intermitentemente al cambiar granularidad Día↔Semana — pendiente digest del browser. **No está reflejada en `docs/STATE.md`** (última edición 2026-06-02, antes del merge de Plan 2.8 el 2026-06-03).
7. **02-jun fue día denso**: 3 bugs distintos resueltos el mismo día (día 1 con `from > to` → producto vacío; T-SQL `TRUE` no aceptado → crash global de `/tag-quality/*`; 3 monthly exports faltantes upstream → 30-may con 2 de 7 subs).
8. **P2 BLOQUEADO hace 9 días**: pipeline de anomalías two-sided + clamp z-score. El `.py` se updateó pero el `.ipynb` no se regeneró — el guardrail CI no atrapó el caso.
9. **Fabric pool retry-on-transient**: se amplió el set tras incidente 28-may. Patrón: si recurre con shape nuevo, agregar al set + test.

### Placeholder o "documentado pero no implementado"

10. Pill "Calidad" en `/tag-quality/overview` = `"Próximamente"` italic.
11. `getDailySpendByTag()` no existe (función pareja a la mensual, contra `daily_spend_by_tag`).
12. `sku_reference.json` (1.090 SKUs) no sincronizado a tabla Delta — bloquea Cost-per-Core-Hour y Cost-per-GB-RAM-Hour.
13. Detector huérfanos SKU semanal — SQL listo, sin wiring.
14. Empty-state UTC cutoff (UI muestra 0 en vez de "datos del [date] se actualizan a las 06:00 UTC").
15. Sustainability (8 KPIs Carbon) — `status: out_mvp`. Future.

### Contradicciones STATE/MEMORY/código

- STATE.md dice **"Sin P0/P1 críticos activos"** pero la regresión Plan 2.8 evolution es exactamente eso. **STATE va una iteración tarde**.
- STATE no usa la palabra "comercial" en la portada; la postura comercial vive en MEMORY (`project_finaiops_commercial`).
- STATE línea 205 lista refactor admin/anthropic-tools como P3 abierto, pero línea 268 dice que el audit 22-may lo cerró colateralmente. Entry zombie.

---

## Sección 2 — Decisiones consolidadas (NO se mueven)

### Arquitectura / tenancy

| Decisión                                                                                                                                                                                                                            | Razón (incidente o memoria)                                                                                                                 |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| **Single-tenant TI724 hoy / multi-tenant Fase 1** con extension points preparados: `cur` end-to-end, `DEFAULT_TAG_KEY_CANONICAL` env-overridable, `*InTenantTz` helpers, storage pattern `stfinaiopscontracts<tenantId-lowercase>`. | STATE línea 213 + memoria `project_finaiops_commercial`. Currency state documentado como **extension point**, NO deuda (commit `2731d8e`).  |
| **Marca FinAiOps, no Numerario.**                                                                                                                                                                                                   | Numerario pausado tras incidente 2026-05-06 (notebooks pisaron 11 tablas). Memoria `feedback_finaiops_brand_only`.                          |
| **Mono-idioma español (approach A2).** Strings hardcoded, NO `next-intl`.                                                                                                                                                           | Decidido 2026-05-25 (commit `ba4b7d9`). Plan 2.7.3 extendió a "voseo → español neutro impersonal" con test guardia `copy-no-voseo.test.ts`. |

### UI / UX

| Decisión                                                                                                            | Razón                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| **Page-level filter bar** (no global header).                                                                       | Migración 3 fases 2026-05-18, commits `714a59f` + `234d63b` + `605a689`.                                 |
| **Formato moneda en-US** (`$1,234`).                                                                                | Notación que el FinOps Colombia reconoce de Azure Portal.                                                |
| **Fallback al mes anterior recortado a D-2** cuando `from > to`.                                                    | Incidente día 1-jun 22:00 hora Col "no hay datos en todo el producto". Fix `bc93487`.                    |
| **Charts: paleta brand OKLCH TI724 + ToggleableLegend + ChartTooltip custom**.                                      | Sesión `/impeccable` 2026-05-25. PRODUCT.md + DESIGN.md anclan dirección.                                |
| **Tag canónico `Application_Service`** + bucket untagged en `tag_key` (NO `tag_value`).                             | Verificado empíricamente 2026-05-16. Bug fixed commit `e55f596`. Memoria `project_ti724_tag_policy`.     |
| **Tag Quality canonical se ANCLA al firmar catálogo o tipificar hallazgo.** Cambios de adopción/plata NO lo mueven. | Juan 2026-05-29: romperlo destruye confianza, churn. Memoria `feedback_tag_quality_canonical_stability`. |

### Data layer

| Decisión                                                                                                                        | Razón                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| **Doble trigger orchestrator 06:00 + 10:00 UTC.**                                                                               | Sanity 2026-05-20: trigger único 04:00 UTC dio D-1 al 76.5%. Doble cumple compromiso "D-1 al ~95% a las 6 AM Col".    |
| **Monthly + Daily exports REQUERIDOS por sub.** Dedup `monthly > daily`.                                                        | Incidente 02-jun: 3 monthly faltantes → 30-may en silver con 2 de 7 subs. Memoria `project_monthly_exports_required`. |
| **FOCUS 1.0r2 estricto en silver.** 8 cols post-1.0r2 + 4 Azure-only en `FORBIDDEN_COLUMNS` del Explorer hasta upgrade 1.2.     | Validado 2026-05-15 con `verify-silver-schema.ts`.                                                                    |
| **`fabricQuery` reintenta una vez con pool nuevo en errores transient** (ELOGIN/aborted/ETIMEOUT/ECONNRESET/ECONNCLOSED/EPIPE). | Iter 1 commit `ab67659`. Iter 2 commit posterior tras digest `4034533381`.                                            |
| **Hard guard NODE_ENV=production + USE_FAKE_DATA=true → throw.**                                                                | Audit graphify 22-may. Defense-in-depth.                                                                              |

### Operativas

| Decisión                                                                                                           | Razón                                                                                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Sin staging — push a `main` = producción.**                                                                      | Mitigación: validar local con `USE_FAKE_DATA=true` + `pnpm --filter web build` antes de push (memorias `feedback_ui_rollback_workflow` + `feedback_next16_build_check`). Declarar rollback path antes. |
| **`docs/STATE.md` es la única fuente de verdad de producto.**                                                      | Audit graphify identificó docs duplicados. `DEPLOY_NOTES.md` y `data-context-for-frontend.md` eliminados 2026-05-15.                                                                                   |
| **MEMORY.md y STATE.md son hechos verificados, no inferencias.**                                                   | Memoria `feedback_no_inferences_in_state`.                                                                                                                                                             |
| **Drizzle-kit migrate se evita.** Workaround tsx con `pg.Client` directo.                                          | Memoria `feedback_drizzle_kit_migrate_silent_fail`.                                                                                                                                                    |
| **Acceso a `finaiops-pg` desde local: firewall rule temporal + cleanup garantizado con `;`.** Nunca echo de creds. | Rotación postgres 2026-05-30 tras leak. Memorias `feedback_no_stdout_leak_for_creds` + `feedback_prod_postgres_firewall_workflow`.                                                                     |

### Out-of-scope explícito

| Decisión                                                             | Razón                                                                                     |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| **Remediación automática de tags → producto `tag-curator` vía MCP.** | Memoria `project_tag_curator_external_product`. Juan 2026-05-29.                          |
| **Gobernanza temporal → producto FinOps externo vía MCP.**           | Memoria `project_finops_mcp_integration_scope`. El catálogo firmado dura indefinidamente. |
| **Sustainability (8 KPIs Carbon) → Roadmap Future.**                 | `agents/library/kpis.json` con `status: out_mvp`.                                         |
| **FOCUS 1.2 upgrade → sesión propia futura.**                        | Refactores de `spend.ts`/`trends.ts`/`explorer.ts` esperan.                               |

---

## Sección 3 — Tensiones técnicas / deuda activa

Priorizado por **impacto comercial real reciente**, no por etiqueta original.

### P1 — Cliente actual o demo lo ve

| #   | Tensión                                                                                                                                                      | Origen                                                                                          |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| 1   | **Regresión Plan 2.8 evolution — abierta, sin diagnóstico.** Crashea intermitente al cambiar granularidad. App Insights no logueó exception. NO en STATE.md. | Memoria `project_tag_quality_plan_2_8_evolution_regression`.                                    |
| 2   | **Contrato TI724 v1 con bug "Owner sin values"** → Cobertura del contrato = `null` → pill "—" con tooltip confunde al cliente que ya firmó.                  | Memoria `project_tag_quality_plan1_live_state`. STATE lo tiene como P3; por impacto real es P1. |
| 3   | **STATE.md va una iteración tarde respecto a la realidad.** "Sin P0/P1 críticos activos" + sin mención sub-tab Evolución.                                    | STATE.md líneas 7 y 180.                                                                        |

### P2 — Mordiendo aunque no crítico, o deuda creciendo

| #   | Tensión                                                                                                                        | Origen                                   |
| --- | ------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------- |
| 4   | **Motor anomalías pipeline: deploy NO efectivo hace 9 días.** `.py` updateado, `.ipynb` no regenerado. Guardrail CI no atrapó. | STATE línea 193.                         |
| 5   | **Denominador Tag Quality headline ≠ by-service.** Score global optimista vs categorías.                                       | STATE deuda + hallazgo Codex round 3.    |
| 6   | **`fabric_ipynb` sync guardrail incompleto.** Causa raíz del #4 y riesgo recurrente.                                           | STATE línea 193.                         |
| 7   | **Coexistencia `cur` end-to-end ↔ siempre USD en prod.** Edge case `cur != 'USD'` sin test.                                    | Memoria `feedback_dont_assume_features`. |

### P3 — Polish y refactor sin urgencia

8. `getDailySpendByTag()` no existe — bloquea UI daily Cost per Application.
9. UX empty state UTC cutoff — usuario UTC-5 a las 23:00 ve 0.
10. `sku_reference.json` no sincronizado a tabla Delta — bloquea Cost-per-Core-Hour / GB-RAM-Hour.
11. Sweep amplio post-fix tag conventions (solo se hizo grep de 2 patrones).
12. Explorer UX bucket `_untagged_=` → `(untagged)`.
13. Detector huérfanos SKU semanal — SQL listo, sin wiring.
14. Refactor `schema.ts` → `INFORMATION_SCHEMA` (bundle con FOCUS 1.2).
15. Explorer follow-ups menores (dedup `fmtCurrency`, skeleton, UTC parse).
16. Refactor `lib/fabric/queries/spend.ts` 40 símbolos (bundle con FOCUS 1.2).
17. Tag clave dropdown dinámico (hoy hardcoded 2 opciones).
18. Columna SQL `cost_covered` emitida pero no consumida post Plan 2.7.
19. `coverage/page.tsx` catch substring-match contra mensaje del helper — exportar const.
20. Drizzle bookkeeping desincronizado.
21. No E2E tests automáticos contra DB real en CI.
22. **Contradicción interna STATE.md sobre refactor admin/Anthropic tools** — P3 abierto vs "cerrado colateralmente" en mismo doc.

### Edge cases ya manifestados (cicatriz documentada)

- Día 1 del mes con `from > to` → fix `bc93487`.
- T-SQL no acepta `TRUE`/`FALSE` literal — memoria `feedback_tsql_boolean_literals`.
- Monthly exports faltantes upstream — memoria `project_monthly_exports_required`.
- AAD token expiry + idle — memoria `project_fabric_pool_elogin`.
- nuqs shared URL keys / shallow:false — memorias `feedback_nuqs_*`.
- Recharts payload types — memoria `feedback_recharts_payload_types`.
- Worktree baseRef pierde commits locales — memoria `feedback_worktree_baseref_local_commits_lost`.

### Inconsistencias upstream Azure CM

- D-1 progresivo durante 12h post-cierre por categoría de servicio (razón del doble schedule).
- AI/ML 94% vs resto 4-22% a ~22h post-cierre (medido 02-jun).
- Latencias publicadas vs reales no coinciden (memoria `project_azure_cm_export_origin`).

### Cohesión Graphify

Audit 22-may cerró las 3 comunidades grandes pre-refactor (0.05-0.06) → 6 sub-clusters 0.11-0.29. God nodes `sql-dates` (12 edges) y `makeFormatter` (11) en rango deseable. Solo deuda zombie es el #22 arriba.

---

## Sección 4 — Next steps de lo YA en pipeline

Items ya decididos en STATE.md / memorias / specs. Costo (S = single session, M = 1-2 sesiones, L = multi-sesión). Sin orden recomendado.

### Tag Quality

| Item                                                               | Costo | Valor         | Riesgo             |
| ------------------------------------------------------------------ | ----- | ------------- | ------------------ |
| Resolver regresión Plan 2.8 evolution (digest + hotfix defensivo). | S     | Alto          | Bajo               |
| Plan 2.8 Calidad (dispersión ortográfica).                         | M     | Alto          | Medio (anclaje)    |
| Plan 3 — Integración Claude nightly batch.                         | M     | Medio         | Medio (costos API) |
| Plans 4-8 (silencios / alertas / etc).                             | L     | Por priorizar | —                  |
| Contrato TI724 v2 — fix bug "Owner sin values".                    | S     | Alto          | Bajo               |
| Tag clave dropdown dinámico (Tag Quality + Spending).              | S     | Medio         | Bajo               |
| Unificar denominador headline vs by-service.                       | M     | Alto          | Medio              |

### Pipeline / Data Layer

| Item                                                               | Costo | Valor         | Riesgo |
| ------------------------------------------------------------------ | ----- | ------------- | ------ |
| Motor anomalías two-sided + clamp z-score (`~/FOCUS/`).            | S-M   | Alto          | Medio  |
| Storage Event Trigger sobre `manifest.json` (Fase 2 orchestrator). | M     | Medio         | Medio  |
| `getDailySpendByTag()`.                                            | S     | Alto          | Bajo   |
| `sku_reference.json` → tabla Delta.                                | S     | Alto          | Bajo   |
| Detector huérfanos SKU semanal — wiring.                           | S     | Medio         | Bajo   |
| Sweep amplio post-fix tag conventions.                             | S     | Medio         | Bajo   |
| Empty-state UTC cutoff UX.                                         | S     | Medio         | Bajo   |
| Onboarding checklist exports (en `~/FOCUS/`).                      | S     | Alto (Fase 1) | Bajo   |

### FOCUS 1.2 upgrade (sesión propia futura)

| Item                                                          | Costo | Valor | Riesgo |
| ------------------------------------------------------------- | ----- | ----- | ------ |
| FOCUS 1.2 upgrade completo + rename map.                      | L     | Medio | Alto   |
| Refactor `spend.ts` (40 símbolos) — bundle con 1.2.           | M     | Bajo  | Bajo   |
| Refactor `schema.ts` → `INFORMATION_SCHEMA` — bundle con 1.2. | S     | Bajo  | Bajo   |

### UI/UX polish (Impeccable, parked)

| Item                                                    | Costo | Valor | Riesgo |
| ------------------------------------------------------- | ----- | ----- | ------ |
| Hero-metric bento /overview con "USD por App tagueada". | S     | Alto  | Medio  |
| Paleta `data-*` dedicada (opción C).                    | S     | Bajo  | Bajo   |
| Translación completa del nav sidebar.                   | S     | Bajo  | Bajo   |
| Versión dinámica del DataFreshnessBadge.                | S     | Medio | Bajo   |
| Sweep voseo en `/sign-in/page.tsx`.                     | S     | Bajo  | Bajo   |
| Refactor Explorer follow-ups menores.                   | S     | Bajo  | Bajo   |
| Explorer UX bucket untagged → `(untagged)`.             | S     | Bajo  | Bajo   |

### Multi-tenant Fase 1 (Roadmap → ahora bloqueante, ver Sección 6)

| Item                                                    | Costo | Valor                | Riesgo |
| ------------------------------------------------------- | ----- | -------------------- | ------ |
| `DEFAULT_TAG_KEY_CANONICAL` per-tenant DB-driven.       | M     | Alto                 | Medio  |
| `sku_reference` per-tenant.                             | M     | Medio                | Medio  |
| Allocation/chargeback flow estructural.                 | L     | Alto                 | Alto   |
| `next-intl` + locale switcher.                          | M     | (post 2 clientes ES) | Bajo   |
| SP per-tenant o central con role assignments dinámicos. | M     | Alto                 | Alto   |
| Workspaces Fabric per-tenant vs filtros por sub.        | M     | Alto                 | Alto   |

### Roadmap Future

| Item                            | Costo | Valor               |
| ------------------------------- | ----- | ------------------- |
| Sustainability (8 KPIs Carbon). | L     | Bajo hasta demanda. |

### Proceso / CI

| Item                                              | Costo | Valor | Riesgo |
| ------------------------------------------------- | ----- | ----- | ------ |
| E2E tests CI workflow contra DB de prueba.        | M     | Medio | Medio  |
| Drizzle bookkeeping sync.                         | S     | Bajo  | Medio  |
| Sincronizar STATE.md con MEMORY.md post Plan 2.8. | S     | Alto  | Bajo   |

---

## Sección 5 — Ideas de features NUEVAS (13 ideas)

### Bucket A — Lo que un cliente nuevo (no TI724) necesitaría

#### 1. Onboarding wizard de Azure CM exports

**Qué:** UI guiada para configurar AMBOS Daily MTD + Monthly TheLastMonth por cada sub. Verifica setup vía Azure REST y marca subs incompletas en rojo.
**Por qué:** Incidente 02-jun (faltaban 3 monthly → 30-may con 2 de 7 subs) se repite con cada cliente nuevo si no se sistematiza. Memoria `project_monthly_exports_required`. Fase 1 multi-tenant no arranca sin esto.
**Costo:** M. **Depende de:** SP con Cost Management Contributor sobre tenant del cliente (Fase 1).
**Out-of-scope:** Ninguno.

#### 2. Roles RBAC lead / operator / viewer

**Qué:** Tres perfiles distinguidos vs allowlist binaria actual.
**Por qué:** Cliente enterprise lo va a pedir. Diferenciación comercial mínima vs herramientas FinOps maduras.
**Costo:** M. **Depende de:** schema Postgres + UI admin + middleware de scope. Auth.js v5 claims custom.
**Out-of-scope:** Ninguno.

### Bucket B — Mitigación proactiva del dolor TI724 reciente

#### 3. Banner de salud de data upstream (cliente-facing)

**Qué:** Banner discreto en /overview: "Data del [date] cubre X de Y subs esperadas". Click → drill-down de qué sub falta.
**Por qué:** Incidente 02-jun del 30-may incompleto era invisible al cliente hasta que el chart "se veía raro". Reduce tickets + transparencia operativa diferenciadora.
**Costo:** S. **Depende de:** `getSubAccountCoverage(date)` query + componente UI. `dim_sub_account` ya provee el "expected".
**Out-of-scope:** Ninguno.

#### 4. Health check funcional ampliado + watchdog operativo

**Qué:** Ampliar `/api/health` a chequeos funcionales: última corrida orchestrator, última fila silver, sanity de `daily_anomaly_baseline`, última firma de contrato. Dashboard `/admin/health` interno.
**Por qué:** Motor anomalías lleva 9 días BLOQUEADO con valores absurdos y el guardrail CI no lo atrapó. Watchdog detecta el shape "deploy no efectivo".
**Costo:** S-M. **Depende de:** queries a `daily_anomaly_baseline`, Fabric API, Postgres.
**Out-of-scope:** Ninguno. Es operational alerting, no FinOps governance.

### Bucket C — Lo que la tesis unit-cost reclama

#### 5. Pantalla Unit Economics dedicada (hub cost-per-X)

**Qué:** Hub con cost-per-VM-Hour SKU (tier 2 baseline, gold table ya materializada), cost-per-Core-Hour, cost-per-GB-RAM-Hour, cost-per-GB-Storage-Month (tier 1, gated), cost-per-Application, cost-per-Environment, cost-per-Resource-Type.
**Por qué:** Memoria `user_finops_thesis_unit_cost`: "no es necesario el ahorro general, para mí el secreto está en el específico, unit cost, esa es mi salsa secreta". Hoy la salsa secreta no tiene página propia.
**Costo:** L. **Depende de:** P3 deuda `sku_reference` Delta para Core-Hour y GB-RAM-Hour. Tier 2 sale sin esa dependencia.
**Out-of-scope:** Ninguno.

#### 6. Denominator data — UI para declarar/subir denominadores externos

**Qué:** Página donde el cliente sube CSV o ingresa manualmente "para junio: 1200 clientes activos, 45M queries". Cruce con cost-per-X computado.
**Por qué:** Memoria `user_finops_thesis_unit_cost`: FOCUS provee numerador, denominador es externo. Es la diferencia entre "cost per tag" (lo que hay) y "cost per business unit" (lo que la tesis reclama).
**Costo:** M (manual upload — decidido Q4). **Depende de:** schema Postgres `tenant_denominators` + UI upload + join engine.
**Out-of-scope:** Ninguno.

#### 7. Cost-per-Application diario (UI + dropdown daily/monthly)

**Qué:** Nueva vista: gasto diario por aplicación con selector daily ↔ monthly. Tabla + línea temporal por app.
**Por qué:** Tier 1 según tesis. Gold table `daily_spend_by_tag` existe; falta función `getDailySpendByTag()` + pantalla que la consume.
**Costo:** S-M. **Depende de:** P3 deuda `getDailySpendByTag()`. UI reusa Spending.
**Out-of-scope:** Ninguno.

#### 8. Catalog Browser — biblioteca KPI/Fórmula visible al cliente

**Qué:** Página `/catalog` que exhibe los 32 KPIs + 20 fórmulas + 64 use cases de `agents/library/` con tier de madurez, capability, persona, estado (live / no exhibido / gated).
**Por qué:** Biblioteca es brief-grade pero vive como JSON interno. Exponerla es marketing-grade — diferenciador vs herramientas que no documentan su catálogo.
**Costo:** S-M. **Depende de:** parser JSON + componente browser + reglas de gating-vs-estado.
**Out-of-scope:** Ninguno.

#### 9. Cost Allocation por reglas declaradas (capability MVP no implementada)

**Qué:** Declarar reglas: "El costo de sub `FinOps` con `Application=Numerario` se asigna 60% a Producto, 40% a Plataforma". Reporte chargeback por dimensión declarada.
**Por qué:** STATE línea 27 confirma "Allocation" como capability del MVP scope. `x_CostAllocationRuleName` está en silver pero solo como filtro Explorer. **Allocation actualmente NO implementada** más allá de leer tags planos.
**Costo:** L. **Depende de:** schema Postgres `allocation_rules` + DSL + apply engine.
**Out-of-scope:** **Cuidado** — la ejecución (cambiar tags en Azure) es `tag-curator`. Aquí solo declarar regla + reportar chargeback.

#### 10. Marketplace & Commitment dashboard

**Qué:** Pantalla dedicada a Commitment Coverage / Savings Rate (`monthly_commitment` + `monthly_savings_rate`) y Marketplace spend (split Microsoft 1st-party vs ISV via `x_PublisherCategory`).
**Por qué:** Tablas existen, KPIs en biblioteca, ninguna pantalla los expone. Capability "Usage Optimization" del MVP incompleta sin Commitment Coverage.
**Costo:** S-M cada una. **Depende de:** queries simples sobre gold tables existentes.
**Out-of-scope:** Ninguno.

### Bucket extra — Propuestas del usuario (necesarias antes)

#### 11. Inventario navegable de recursos (resource detail con historial)

**Qué:** Navegación item-by-item: lista de `ResourceId` con costo total y trend, drill-down a `/resource/<id>` con costo histórico + anomalías + cambios en tags/SKU/región + charges desglosadas + link a Azure Portal.
**Por qué:** Hoy Explorer es self-service de query SQL-style, NO navegación por item. Encaja con tesis unit-cost (per-resource es la granularidad más fina) y con dolor reciente (diagnóstico más rápido del "30-may con 2 de 7 subs"). Falta el surface "resource detail".
**Costo:** L. **Depende de:** página detail + query layer agregando por `ResourceId` + cruce con anomalies + change detection.
**Out-of-scope:** Ninguno.

#### 12. Licenciamiento + split en features (packaging comercial)

**Qué:** Modelo de tier (Standard / Pro / Enterprise) con feature flags por tenant. Schema Postgres `tenant_plans` + `plan_features` + middleware de gating. Página `/admin/billing` con plan activo + upgrade path.
**Por qué:** Producto "Va a la venta" desde 2026-05-16 (STATE línea 17). Sin packaging no hay diferenciación de precio. Fuerza decisiones arquitectónicas: ¿Allocation/Chargeback es Enterprise? ¿Chat AI es Pro?
**Costo:** L. **Depende de:** decisión de qué va en qué tier, integración billing, middleware feature gating cross-cutting. Idea #2 (RBAC) y multi-tenant Fase 1 son pre-requisitos parciales.
**Out-of-scope:** Ninguno. **Nota:** feature gating debe ser server-side enforced.

#### 13. Drill-down intuitivo cross-page (UX consistente)

**Qué:** Patrón sistemático "click en cualquier valor → navegar al detalle con contexto preservado". Hoy parcial (Anomalies → Explorer con 14d previos). Falta: KPI tile → Spending pre-filtrado; SubAccount → /resource/<id>; chart bar click → Explorer filtrado; breadcrumb cross-page; hover sugerente.
**Por qué:** Feedback acumulado sugiere que el usuario piensa visualmente. Item #11 (Inventario) lo necesita. Los pre-filtros ya hechos demuestran que funciona — falta sistematizar.
**Costo:** M. **Depende de:** patrón `useDrillDownLink(target, contextFilters)` reusable + decisión de qué es clickeable + URL state como source of truth (nuqs ya lo es).
**Out-of-scope:** Ninguno.

### Ideas excluidas

- **En pipeline / parked**: hero-metric bento /overview, locale switcher, versión dinámica `DataFreshnessBadge`, sweep voseo `/sign-in`, detector huérfanos SKU semanal.
- **Conflicto con out-of-scope**: recordatorios temporales (→ MCP externo), one-click fix Azure (→ tag-curator), reportes Sustainability (→ Future), marca Numerario.

---

## Sección 6 — Respuestas a preguntas decisivas + tensión

### Respuestas

| Q                                                        | Respuesta del usuario                                                 | Implicación                                                                                                                |
| -------------------------------------------------------- | --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| **Q1 — Cliente #2 idioma + madurez + horizonte**         | Inglés después. **2 clientes ya firmados** (presumiblemente español). | Multi-tenant Fase 1 deja de ser roadmap futuro y pasa a ser **bloqueante comercial inmediato**. `next-intl` puede esperar. |
| **Q2 — Tag Quality deep vs Unit Economics + Inventario** | **Tag Quality.** Profundizar Plans 2.8 Calidad + Plans 3-8.           | Ideas #5 (Unit Economics) y #11 (Inventario) **bajan en prioridad** hasta cerrar Tag Quality.                              |
| **Q3 — Licenciamiento antes o después del cliente #2**   | **Pronto, salir al mercado.** Orden A.                                | Idea #12 (Licenciamiento) sube a frente. Multi-tenant + RBAC son pre-requisitos parciales.                                 |
| **Q4 — Denominator data manual vs integraciones**        | **Manual primero.**                                                   | Idea #6 (Denominator) arranca como CSV upload / form mensual. Integraciones quedan para Fase 2.                            |
| **Q5 — Pricing público o interno**                       | **Público.**                                                          | Idea #12 escala a producto-grade con página `/pricing` visible, tiers comparados, copy comercial pulido.                   |

### Tensión detectada

**Q1 + Q2 + Q3 simultáneos no caben en el mismo sprint.**

- **Q1** (2 clientes firmados) → Multi-tenant Fase 1 + Onboarding wizard (#1) + RBAC (#2) son urgentes.
- **Q2** (Tag Quality deep) → Plan 2.8 Calidad + Plans 3-8 demandan ciclos del feature flagship.
- **Q3** (Licenciamiento pronto + Q5 pricing público) → Idea #12 demanda decisiones de tier + integración billing + página pricing.

Las tres compiten. Es resolvible (paralelo con contratación / secuenciar con cliente #2 firmado antes / aceptar que algo demora) pero la priorización real es decisión del usuario, no de este doc.

### Posibles secuenciaciones (no recomendadas, mostradas para discusión)

- **Secuencia A — Comercial primero**: bloque 1 = #1 + #2 + #12 + multi-tenant Fase 1. Tag Quality Plan 2.8 Calidad pausado hasta cerrar. Cliente #2 entra a un producto packaged.
- **Secuencia B — Tag Quality primero**: bloque 1 = Plan 2.8 Calidad + cierre regresión Plan 2.8 evolution + fix contrato TI724 v2. Multi-tenant + #12 entran después con cliente #2 en single-tenant temporal.
- **Secuencia C — Paralelo**: dos frentes simultáneos requieren contratación o aceptar que un frente demora.

---

## Apéndice — Health metrics medidos

- **Tests**: 37 archivos vitest, ~303 passed post-Plan 2.8 (baseline 266 + Plan 2.8 add). 0 skipped.
- **Deploys**: 20/20 últimos verde en main (junio). 8 deploys el 02-jun, 7 el 01-jun, 6 entre 31-may y 02-jun. Ritmo alto, todos exitosos.
- **Hotfixes recientes**: 02-jun = 3 bugs distintos en un día (día 1 / T-SQL TRUE / monthly exports upstream). Densidad alta como indicador de superficie de error real.
- **Regresiones abiertas**: 1 (Plan 2.8 evolution intermitente, sin diagnóstico, no en STATE).
- **P2 bloqueados**: 1 (motor anomalías pipeline, 9 días sin avance).
- **Memorias persistentes**: 33 entradas en MEMORY.md cubriendo feedback de usuario, decisiones de proyecto, referencias externas, lecciones técnicas.

---

## Apéndice — Fuentes leídas

1. `docs/STATE.md` — fuente única de verdad (versión 2026-06-02).
2. `docs/diagrams/architecture.md` — arquitectura visual (2026-05-28).
3. `graphify-out/GRAPH_REPORT.md` — grafo del código (commit `f17d9358`, 2026-06-02).
4. `~/.claude/projects/-Users-juanperez-FinAiOps/memory/MEMORY.md` + 8 memorias citadas: `project_tag_quality_plan_2_8_evolution_regression`, `project_tag_quality_plan1_live_state`, `user_finops_thesis_unit_cost`, `feedback_tag_quality_canonical_stability`, `project_finops_mcp_integration_scope`, `project_tag_curator_external_product`, `project_monthly_exports_required`, `project_finaiops_commercial`.
