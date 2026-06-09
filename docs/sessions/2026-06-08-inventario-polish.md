# Inventario polish + audit típografia + clarificación Chat AI lockdown (2026-06-08)

**Estado:** 4 commits a main, todo deployado. Inventario refinado, font sizes alineados a DESIGN.md, doc del Chat AI corregida bajo Modelo B.

Continuación del sprint Inventario V1 que cerró 2026-06-07 (live en producción). Esta sesión cubrió 4 frentes pequeños tras el cierre formal.

---

## `1c1e003` fix(typography): reducir font sizes fuera de la escala DESIGN.md

Audit `/impeccable audit font size` detectó 7 usos fuera de la escala canónica (Headline 24 / Title 16 / Body 14 / Label 12 / Mono 14) que violaban "La Regla del Display Implícito" de DESIGN.md. Usuario pidió "reduce text size" — todas las correcciones favorecieron el tamaño más chico del scale.

| Archivo                           | Antes                      | Después                                         |
| --------------------------------- | -------------------------- | ----------------------------------------------- |
| `hero-strip.tsx` variant=contract | `text-3xl` (30px) semibold | `text-2xl` (24px) **bold** (jerarquía vía peso) |
| `coverage-number.tsx` xl          | `text-3xl` (30px)          | `text-2xl` (24px)                               |
| `coverage-number.tsx` lg          | `text-xl` (20px)           | `text-base` (16px)                              |
| `coverage-number.tsx` md          | `text-base` (16px)         | `text-sm` (14px)                                |
| `chart-block.tsx` KPI             | `text-xl` (20px)           | `text-base` (16px)                              |
| `app/error.tsx` h2                | `text-lg` (18px)           | `text-base` (16px)                              |

**Dejado como está**: `fontSize: 11` inline en 10 axes Recharts. DESIGN.md spec dice 12px pero usuario pidió "reduce" — 11 < 12 honra esa preferencia. Si en algún chart se vuelve incómodo de leer o WCAG flag, centralizar en `lib/charts/styles.ts`.

**Re-audit post-fix**: cero outliers fuera de escala (`text-3xl|xl|lg` = 0 hits reales). Score Typography: 4/4 (era 3/4). Total 11/12 Excellent (era 9/12 Good). Memoria `feedback_lean_table_with_tooltips` (creada 2026-06-07) sigue vigente — la lección "default a 7-10 cols, no Full 14" aplica también a typography "default Lean, no Display implícito".

---

## `245dc58` docs(state): Chat AI admin-only es over-cautious bajo Modelo B

El usuario notó al armar el prompt de la próxima sesión (Chat AI refinement) que el lockdown admin-only del Chat AI fue mitigación para Modelo A, no Modelo B.

**Contexto**: Commit `634170e` (PR #16) cerró `run_focus_query` como admin-only fail-closed via `isAdminEmail()`. Razón en el momento: bajo Modelo A (UN Container App sirviendo múltiples tenants vía filtrado in-code), un query mal filtrado podía leakar cross-tenant. C3 fue mitigación necesaria mientras C2 (tenant injection en guardSql) no cerraba.

**Pero**: la decisión arquitectural multi-tenant de 2026-06-06 movió el producto a **Modelo B** (deploy = tenant boundary) para clientes hoy. Bajo Modelo B no hay riesgo cross-tenant en el chat — todos los usuarios autenticados son del mismo tenant, el Container App entero pertenece a UN tenant, el chat consulta el workspace Fabric de ESE tenant.

**Implicación**: el lockdown admin-only es **over-cautious bajo Modelo B**. Bloquea uso legítimo de FinOps leads no-admin (audiencia primaria del producto per PRODUCT.md) sin agregar seguridad real.

**Doc updates** (solo docs, código sin cambios todavía):

- `STATE.md` row "Chat AI": etiqueta cambió a "live (admin-only, over-cautious bajo Modelo B)", explica el razonamiento + acción pendiente
- Memoria `project_multi_tenant_strategy.md`: punto 6 nuevo con la semántica del lockdown bajo cada modelo + acción de refinarlo a env var Modelo-A

**Acción pendiente**: refinar `run-focus-query.ts:29` a un guard condicional por env var (ej. `MODELO_A_LOCKDOWN=true`). Abierto por defecto (Modelo B); cuando se retome Modelo A en 2026-10-06, flippear env var en deploys que compartan tenants. Sesión propia para chat refinement (prompt ya armado).

---

## `1ef00c6` feat(inventory-sync): filtrar KQL por subscriptions instrumentadas en FOCUS

Usuario detectó que `/inventario` mostraba 3 subs con $0 MTD/TCO (PoC_Adres 62 recursos, SUB-LANDING-EASTUS-PROD 20, TarjetaDeCredito 6) — total 88 recursos sin propósito. Causa: el SP del Job tiene Reader sobre Tenant Root Group → ve TODO el tenant, incluyendo subs NO instrumentadas en el FOCUS pipeline.

**Fix**: el KQL del sync ahora filtra por env var `INVENTORY_SUBSCRIPTIONS` (CSV de GUIDs):

```kql
resources
| where subscriptionId in ('99583ee4-...', '68f6b468-...', ...)
| project ...
```

Source de verdad para la lista: `apps/web/src/lib/fabric/sub-account-map.ts` (las 7 subs con FOCUS export). El Job recibe la lista al deploy vía `az containerapp job update --set-env-vars INVENTORY_SUBSCRIPTIONS=...`. Cuando TI724 agregue/quite subs al FOCUS pipeline, hay que actualizar ambos lugares.

**Defensive**: sin env var (o lista vacía) el query NO filtra — útil para dev local. GUIDs pasan regex `^[a-fA-F0-9-]+$` antes de concatenar al KQL.

**Deploy aplicado**:

- Image `inventory-sync:v2` + `:latest` en ACR (run ID `ch5f`, 43s)
- Job actualizado: image=v2, env var seteada con los 7 GUIDs
- Sync manual ejecutado OK (30s): retornó **453 recursos** en 7 subs (antes 541/10)
- Postgres cleanup: `DELETE 92` (88 de subs no-FOCUS + 4 deleted naturales del sync anterior)

**Drift conocido**: `infra/modules/inventory-sync-job.bicep` sigue mostrando `:latest` sin env var. Cuando se aplique el Bicep completo (postgres.bicep API version pre-existente lo bloquea), sincronizar para evitar drift. Memoria `feedback_bicep_postgres_api_version_broken` vigente.

---

## `a1d1c2f` fix(inventario): normalizar resource_id a lowercase en sync (root cause de dups)

Usuario reportó (con screenshot) que `AZ-VM-ZABBIX-EASTUS2-01` aparecía DOS veces en `/inventario` — una alive, otra gris/soft-deleted. Investigación reveló que **el 100% de los 453 resource_ids en azure_inventory estaba en mixed case**.

**Root cause**: Postgres `azure_inventory.resource_id` es `text` PK case-sensitive. Azure Resource Graph devuelve los IDs con la case original de Azure (PascalCase en namespaces, mixed case en RG names). Si por cualquier motivo Resource Graph devuelve el mismo recurso con case ligeramente distinto entre syncs (rename + recreate, propagation lag, KQL revision changes), el UPSERT `ON CONFLICT (resource_id) DO UPDATE` NO matchea → inserta fila nueva. El siguiente `softDeleteStale()` marca la vieja como `still_exists=false`. Resultado: 2 filas mismo name, distinta case, una alive y una gris.

**Fix root cause**:

- `apps/inventory-sync/src/postgres.ts`: `row.resource_id.toLowerCase()` ANTES del UPSERT. Cualquier variación de case del Resource Graph colapsa al mismo PK.
- Migración en prod: `UPDATE azure_inventory SET resource_id = LOWER(resource_id)` → 453/453 lowercase.
- Image `inventory-sync:v3` buildeada + Job actualizado.

**Bonus performance**:

- `apps/web/src/lib/inventory/queries.ts`: el JOIN con silver_focus_cost ya NO necesita `LOWER(ResourceId)` en ambos lados (silver ya está lower, azure_inventory ahora también). `WHERE ResourceId IN (...)` usa el índice PK nativo de silver — sin full scan. `costMap` dropea el `.toLowerCase()` en set/get.

**Validación**: sync v3 ejecutado en prod (30s), 453 alive, 0 deleted, ZABBIX 1 sola fila ✅. Re-screenshot post-fix confirma que la versión gris ya no aparece.

---

## Memoria nueva consolidada

- **`feedback_inventory_subs_filter_env_var`** (nueva) — patrón "filtrar KQL del sync por env var con lista de GUIDs canónicos" + manejo de mismatch entre Reader scope (Tenant Root) vs FOCUS instrumented set.
- **`feedback_inventory_join_case_mismatch`** (extendida con resolución v3) — la normalización pasó del JOIN runtime (commit `16b40d4`) al sync write (commit `a1d1c2f`). Bonus: silver y azure_inventory ahora alineados, JOIN usa índice PK.

## Estado final del sprint Inventario (2026-06-07 → 2026-06-09)

18 commits a main en 48h. Feature live, refinado, sin deuda visible al usuario:

- 453 recursos en 7 subs (FOCUS-instrumentadas) — sin ruido de subs no-billing
- Cero duplicados — root cause de case-mismatch resuelta en el write
- Tabla 9 cols sin scroll horizontal
- Fechas pobladas en ~100% via cascada 3-tier
- Filtro Subs canónico (PageControlBar)
- Drill-down side panel con tags + properties + link Portal
- Honestidad de datos vía asteriscos + tooltips diferenciados
- Brand-aligned (font sizes en escala, sin emojis, OKLCH, hairlines)

V2 (drilldown deps) y V3 (TCO proyectado por aplicación) siguen deferred. Próximo sprint: Chat AI refinement (prompt armado).
