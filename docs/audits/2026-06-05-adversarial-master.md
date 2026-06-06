# Adversarial Review — Master Report

**Fecha:** 2026-06-05
**Rama:** `audit/adversarial-2026-06-05`
**Método:** 5 agentes paralelos especializados (multi-tenant, SQL injection, correctitud, resiliencia, tests) sobre la base `1356 nodos / 2658 aristas / 119 comunidades`.
**Estado del producto:** prod corriendo `4fe08bb` + commits 2026-06-02→05.

---

## Veredicto

**No ingresar cliente #2 sin completar Fase 1 abajo.** Las paredes multi-tenant existen como nombres (variable `tenantId`) pero no como mecanismo de aislamiento. Quedan dormants varios issues que se vuelven críticos al momento de onboarding del segundo cliente o de firmar un SLA.

> **Codex validation (2026-06-05):** veredicto general "needs-attention, no-ship for cliente #2 is proportional". Reranking aplicado: **C1-C4 y C7-C8 quedan CRITICAL**; C5 stays CRITICAL **solo apareado con C4** (blob path traversal framing era overstated — Azure Blob virtual paths no crean filesystem traversal por sí mismos); **C6/C9/C10 bajan a HIGH** salvo que el release gate requiera explícitamente multi-tenant confidentiality/SLA rollback controls. Codex agregó: HIGH server actions bypass de allowlist en `apps/web/src/server/actions/allowed-users.ts:10-14`; MEDIUM DoS path en chat sin length cap; MEDIUM `propose_chart` que reporta success cuando el FK falla silenciosamente. Ver `docs/audits/2026-06-05-codex-validation.md`.

---

## Hallazgos CRITICAL (10)

| #   | Issue                                                                                              | Archivo                                                                                                                                                    | Reporte fuente |
| --- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| C1  | `resolveTenantId()` devuelve `process.env.TENANT_ID` global, no resuelve por sesión                | `apps/web/src/lib/config/tenant.ts:13-15`                                                                                                                  | Pase 1         |
| C2  | TODAS las queries Fabric son tenant-blind (sin `WHERE tenant_id`)                                  | `lib/fabric/queries/*` (9 archivos), `server/services/explorer*.ts`, `trends.ts`, etc.                                                                     | Pase 1         |
| C3  | Chat AI ejecuta SQL via `run_focus_query` contra el Lakehouse compartido sin predicado tenant      | `apps/web/src/lib/anthropic/tools/run-focus-query.ts:23-63` + `sql-guard/index.ts` (no tiene concepto de tenant)                                           | Pase 1         |
| C4  | `/api/tag-contract/sign` trustea `body.tenantId` sin cross-check con sesión                        | `apps/web/src/app/api/tag-contract/sign/route.ts:66`                                                                                                       | Pase 1         |
| C5  | `uploadContractMd()` no valida `tenantId` ni shape de path; Managed Identity es account-wide       | `apps/web/src/lib/azure/blob.ts:34-50`                                                                                                                     | Pase 1         |
| C6  | `sub-account-map.ts` hardcodea las 7 subscripciones de TI724                                       | `apps/web/src/lib/fabric/sub-account-map.ts:10-19`                                                                                                         | Pase 1         |
| C7  | Fórmula cobertura Evolution: bucket-wide denominator vs spec per-key. **45% mostrado vs 82% real** | `apps/web/src/server/services/tag-quality-evolution.ts:104-119` vs spec `docs/superpowers/specs/2026-06-02-tag-quality-plan-2-8-evolution-design.md:43-44` | Pase 3         |
| C8  | Anomaly detection: one-sided + sin clamp [-100, 100]. z_score reales llegan a 10^14                | `~/TI724/numerario-focus/notebooks/build_03_build_daily_aggregates.py:100`                                                                                 | Pase 3         |
| C9  | `DataFreshnessBadge` es string literal; no detecta gold table staleness                            | `apps/web/src/components/layout/data-freshness-badge.tsx:13`                                                                                               | Pase 4         |
| C10 | Deploy sin auto-rollback. Smoke falla → image rota queda activa                                    | `.github/workflows/deploy.yml:59-69`                                                                                                                       | Pase 4         |

## Hallazgos HIGH (10)

| #   | Issue                                                                                                     | Reporte fuente |
| --- | --------------------------------------------------------------------------------------------------------- | -------------- |
| H1  | NextAuth session 7 días, allowlist no se re-checea en `/api/*` (revoked user keeps API access for a week) | Pase 1         |
| H2  | Numéricos (`topN`, `minZ`, `lookbackDays`) interpolados raw en SQL — defensa por convención únicamente    | Pase 2         |
| H3  | `?subs=` URL no tiene format assertion; un consumidor que olvide `quoteList` = SQLi                       | Pase 2         |
| H4  | `signContract` no es idempotente — doble click = contratos duplicados                                     | Pase 4         |
| H5  | Auth fallback a env vars cuando Postgres da error (`allowlist.ts:35,51` swallow)                          | Pase 4         |
| H6  | Container App `minReplicas: 1` — SPOF; geoRedundantBackup `Disabled`, HA `Disabled`                       | Pase 4         |
| H7  | `naming.ts` swallowea regex inválidas → reporta 100% compliance cuando está roto                          | Pase 4         |
| H8  | AppInsights provisionado pero NO cableado al container — 0 alertas                                        | Pase 4         |
| H9  | Coverage queries no filtran `billing_currency` — multi-currency tenant = números nonsense                 | Pase 3         |
| H10 | `period-buckets.ts` 100% UTC, no honra `tenantTz` que el spec mandata                                     | Pase 3         |

## Hallazgos MEDIUM (8)

| #   | Issue                                                                                        | Reporte fuente |
| --- | -------------------------------------------------------------------------------------------- | -------------- |
| M1  | 14 sitios con try/catch que silencian errores sin log                                        | Pase 4         |
| M2  | `signContract` blob upload fuera de la transacción Postgres — orphan possible                | Pase 4         |
| M3  | `assertTagKeySafe` rechaza Unicode legítimo (`región`, `centroCosto`) — bloqueador LATAM     | Pase 2         |
| M4  | ~13 sitios con `TI724` / `Bogotá` / etc. hardcodeados                                        | Pase 5         |
| M5  | Tests assertando hardcoded shape (`length === 7`) — el test es el blocker, no el detector    | Pase 5         |
| M6  | 0 cobertura para `/api/health`, `/api/chat`, concurrencia, payloads grandes                  | Pase 5         |
| M7  | Schema drift indetectado (mock vs Fabric real, `GOLD_TABLE_KEYS` mantenido a mano)           | Pase 5         |
| M8  | Coverage `coberturaRatios.push(0)` cuando denominator 0 → sub sin gasto arrastra el promedio | Pase 3         |

## Hallazgos LOW

- `[`/`]` no escapados en LIKE patterns (pattern injection, no SQLi)
- Sin length cap en `?subs[]` (DoS adjacent)
- `buildSilverSql` acepta columnas no-groupby-válidas (error opaco)
- Mutaciones plausibles que sobreviven los tests (`>=` vs `>`, etc.)

---

## Patrones cross-cutting

1. **"Defensa por convención"** — el código es seguro porque cada call-site recuerda envolver en `'...'`, validar formato, escapar comillas. Funciona hoy. Un solo olvido = bug. Recomendación estructural en Pase 2: typed SQL fragment builder (branded types).

2. **Acknowledgement sin implementación** — múltiples extension points (`Currency State`, `Tenant TZ`, `Language A2`) están marcados en docs y firmas de funciones, pero el código los ignora. Cliente #2 expone esto.

3. **Tests defienden bugs pasados, no clases enteras de bugs** — la suite está construida sobre incidentes resueltos. Nuevas clases de bugs (concurrencia, large payloads, schema drift, chat tools) tienen 0 cobertura.

4. **Observability gap operacional** — AppInsights está provisionado pero no consumido. Es la diferencia entre "tener cámaras" y "tener cámaras enchufadas".

---

## Plan de acción priorizado

### Fase 1 — Antes de cliente #2 (1-2 semanas de trabajo serio)

**Multi-tenant boundary:**

1. Agregar `tenantId` a tablas `users` + `allowed_users` y resolver desde sesión, no env.
2. Reemplazar callers de `resolveTenantId()` con `getSessionTenantId(session)`.
3. Rechazar `body.tenantId !== session.tenantId` en `/sign-contract` + validar shape (`/^[A-Z0-9_-]{1,32}$/`).
4. Inyectar predicado tenant en SQL guard O migrar a per-tenant Lakehouse views.
5. Re-chequear `isEmailAllowed` en cada `/api/*` route (centralizar en helper).
6. Per-tenant Blob container (no path scoping con Managed Identity account-wide).
7. Migrar `sub-account-map.ts` a tabla Postgres `tenants.sub_accounts` (FK `tenant_id`).
8. Deshabilitar `run_focus_query` chat tool para usuarios no-admin hasta que predicado tenant esté en el guard.

**Operacional:** 9. Conectar AppInsights al Container App env (`APPLICATIONINSIGHTS_CONNECTION_STRING`). 10. Configurar 3 alertas mínimas: gold table staleness, 5xx rate `/api/*`, smoke test failure → auto-rollback. 11. `minReplicas: 2`. 12. Split `/api/health` en `/livez` (process-only) + `/readyz` (deps). 13. Deploy con auto-rollback: capturar revision previa, smoke fail → reactivar.

### Fase 2 — Quality + correctness (1 semana)

14. Fix fórmula Evolution Coverage a per-key denominator.
15. Fix anomaly engine: two-sided + clamp [-100, 100] + deploy real.
16. `DataFreshnessBadge` dinámico (query `MAX(charge_period_start)` con threshold).
17. Plumear `tenantTz` a `period-buckets.ts` + `bucketsForRange`.
18. Filtrar `billing_currency` en coverage queries.

### Fase 3 — Endurecimiento (2-3 semanas mezcladas)

19. Typed SQL fragment builder estructural (closes class of bugs).
20. Idempotency-Key en `/sign-contract`.
21. Centralizar try/catch logging (14 sites).
22. Migrar hardcoded TI724/Bogotá a config tenant-driven.
23. Tests faltantes: `/api/health`, `/api/chat`, concurrencia, large payload, schema drift.
24. Postgres HA + geoRedundantBackup.

---

## Reportes fuente

- `docs/audits/2026-06-05-adversarial-pase-1-multi-tenant.md`
- `docs/audits/2026-06-05-adversarial-pase-2-sql-injection.md`
- `docs/audits/2026-06-05-adversarial-pase-3-correctness.md`
- `docs/audits/2026-06-05-adversarial-pase-4-resilience.md`
- `docs/audits/2026-06-05-adversarial-pase-5-tests.md`

---

## Lo que NO encontramos (positivo)

- **0 SQL injection actualmente explotable** en call-sites activos
- **0 path traversal demostrable** en Blob hoy (pero porque ningún atacante pasó por allí; el código sí lo permite)
- **0 race conditions ya en producción** (pero porque el feature de concurrencia no se ejerce, no porque esté testeado)
- Retry logic de Fabric es el componente más maduro
- TZ math está bien testeada (cuando se usa)
- Tests cubren correctamente bugs que ya ocurrieron en prod
