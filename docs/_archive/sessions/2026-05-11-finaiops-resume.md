# FinAIOps — Resumen de sesión 2026-05-11

Documento autocontenido para retomar la conversación con Claude Code sin perder contexto. Reúne quién sos, qué proyectos manejás, qué pasó hoy, qué quedó andando, y qué falta.

---

## El operador (vos)

- **Juan Pérez** (`juan.perez@ti724.com`, admin: `juan.admin@ti724.com`).
- Owner/operator en TI724. Hablás español (Colombia).
- "No soy dev": entendés arquitectura y producto, no escribís código. Delegás ejecución técnica a Claude/consultores.
- Forma de trabajar: confirmaciones cortas paso a paso, costos en USD/mes, frases concisas. Scrolleás con Shift+↑/↓.
- Caños fuertes: detectás causas raíz rápido cuando algo no cuadra. Pediste filosofía clara para los filtros del dashboard ("si yo aplico un filtro se supone que debe aplicarlo y sumar; si quiero MTD lo elijo explícitamente").

---

## Los 3 productos (no confundir)

| Producto      | Repo                                                     | Estado                    | Notas                                                                                                                                  |
| ------------- | -------------------------------------------------------- | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| **FOCUS**     | `~/FOCUS` (github `juanpper1984/FOCUS`)                  | Data layer activo         | Microsoft Fabric. Pipeline `dp_post_hub` daily 06:00 UTC. Alimenta tablas legacy (silver*focus_cost, daily_spend_fact, 7× monthly*\*). |
| **FinAIOps**  | `~/FinAiOps` (github `juanpper1984/finaiops`)            | **Producto live en prod** | Dashboard FinOps. Lee del workspace `ws-finaiops-prod` en Fabric. Consumidor de FOCUS.                                                 |
| **Numerario** | `~/TI724/numerario-focus` + `~/TI724/numerario-finaiops` | **Pausado**               | Rebrand/refactor de FinAIOps. Schema FOCUS 1.2 multi-tenant. Vive en `ws-test`. Causó el incidente del 6-may por compartir workspace.  |

**Branding:** FinAIOps es el nombre interno. Numerario es la marca comercial nueva (pausada). Hoy lo que opera es FinAIOps.

---

## Hoy 2026-05-11 — Arco completo

### 1. Diagnóstico del incidente del 6-may

La sesión paralela de Numerario subió notebooks regenerados al **mismo workspace** `ws-test` el 6-may 21:58 (Colombia). Los notebooks nuevos escriben a `silver_daily` + `gold_monthly_consolidated` (schema nuevo), no a `silver_focus_cost` ni a las 7 `monthly_*` que FinAIOps lee. Resultado: las 11 tablas que el frontend FinAIOps lee quedaron congeladas en May 5 / Apr 30.

### 2. Cutover de aislamiento (~1h 30min)

Creamos infraestructura nueva, paralela a `ws-test`, en la misma capacity F4 (costo extra $0):

- **`kv-finaiops-prod`** en `rg-finaiops-prod` — Key Vault nuevo con 9 secrets copiados de `kv-kpi-platform`.
- **`ws-finaiops-prod`** (id `1ac3ca9d-f4ee-4a69-ab46-3a515ba67a12`) — workspace Fabric nuevo.
- **`lh_focus_data`** (id `aeb24030-b117-42e0-aac6-d08b07cf63ac`) en ese workspace.
- **`dp_post_hub`** (id `687115d7-0241-4bb9-9a20-b7cb619c4fe4`) — pipeline replicado, daily 06:00 UTC desde 12-may.
- **5 notebooks originales** subidos desde `~/FOCUS/notebooks/fabric_ipynb/`.
- **SP `sp_kpi_reader_test`** asignado como Viewer en el workspace nuevo (least privilege).
- **Container App `finaiops-web`** cutover: env vars `KV_FINAIOPS_URI` y `KV_FABRIC_URI` repuntadas a `https://kv-finaiops-prod.vault.azure.net`.

### 3. Alta de 4 subs TI724 nuevas (~10min)

Ya teníamos `FinOps`, `12K`, `CLIENTES-PRODUCCION`. Agregamos:

- TI724-PRODUCCION (`520747ec-...`) → `exports-ti724prod/`
- TI724-PRUEBAS (`c7e85eaa-...`) → `exports-ti724pru/`
- TI724-AI-PRODUCCION (`40e29a37-...`) → `exports-ti724aiprod/`
- TI724-AI-PRUEBAS (`258723d2-...`) → `exports-ti724aipru/`

Por sub: 1 daily MTD + 1 monthly recurring + 12 backfills históricos. **56 exports totales nuevos.** SUB-LANDING-EASTUS-PROD intencionalmente excluido (sin permisos).

Bug fixed en `~/FOCUS/scripts/backfill-cost-management-exports.py`: la API de Cost Management exige `recurrencePeriod.to` futuro aunque `status: Inactive`. Hardcoded a `2030-12-31`. Commiteado y pusheado.

### 4. Bug fix dashboard FinAIOps — Filter Philosophy (~30min)

Reportaste que "Últimos 7 días" mostraba `$0` en los KPIs Total/MoM/Top servicios. Diagnóstico: `monthly_spend_fact` está keyado a `billing_month = first-of-month`. Compararlo contra `from=2026-05-04` excluye toda fila de mayo porque `'2026-05-01' < '2026-05-04'`.

Primer patch (commit `08e0591`): floor a first-of-month → KPIs mostraban valores PERO eran del mes entero, no del período seleccionado. Vos correctamente identificaste que "no era fidedigna" — el filtro debe sumar exactamente lo que dice.

Segundo patch (commit `912627b`):

- `getMoMComparison` ahora usa `daily_spend_fact` cuando hay filtro de fechas; suma exactamente esa ventana y compara contra la ventana inmediatamente anterior del mismo largo (apples-to-apples).
- `getMonthlySpendByService` (Top servicios): igual switch a daily cuando hay filtro.
- `getMonthlySpendByTag` y `getCoverageByService` en tags.ts: floor a first-of-month (no existe daily tag table, monthly es la finest available).
- 3 tests nuevos cubren los paths nuevos.

**Default no-filter (vista "Mes en curso"): NO cambia** — sigue usando `monthly_spend_fact` (rápido, pre-aggregado).

---

## Estado actual de la infraestructura

### Costos / capacity

- Fabric `focusdevcap` F4 = ~$524 USD/mo (compartida: `ws-test` Numerario + `ws-finaiops-prod` FinAIOps).
- Container App `finaiops-web`: ~$X/mes (pequeño, no relevante).
- KV nuevo: ~$0.03/mes.
- Storage: despreciable.

### Lo que corre solo

- Pipeline `dp_post_hub` en `ws-finaiops-prod` daily 06:00 UTC.
- 7 Cost Management exports alimentando `focusdevlanding/focus-test/`.

### Container App `finaiops-web` en prod

- Revisión `0000022` (commit `912627b`), Healthy.
- URL: `https://finaiops-web.agreeablemoss-dd0b8e8c.eastus2.azurecontainerapps.io`.
- `/api/health` verde en `fabric`, `postgres`, `anthropic`, `key_vault`.

### Tablas en `lh_focus_data` (ws-finaiops-prod)

11 tablas con data fresca hasta 2026-05-10 (o backfill hasta 2025-05 para 4 nuevas subs).

---

## Pendientes (no urgentes)

1. **`monthly_carbon_per_spend` poblada**: requiere correr notebook 06 manualmente con permisos de Azure Carbon Optimization API sobre el workspace identity. Hoy la tabla existe vacía.
2. **Borrar `kv-kpi-platform` legacy**: después de ~7 días estables del KV nuevo.
3. **Numerario reactivación**: cuando se decida retomar, su workspace `ws-test` sigue intacto. Pueden trabajar sin pisar FinAIOps.
4. **MEMORY.md y referenciados** ya capturan todo (auto-load por Claude Code).
5. **Daily MTD de las 4 subs nuevas**: caen en el próximo ciclo (12-may 06:00 UTC).
6. **`finaiops-web` user identity en git**: warning "juanperez@Juans-MacBook-Pro.local" en los commits. Recomendado: `git config user.email "juan.perez@ti724.com"` en cada repo.

---

## Files clave para Claude futuro

Memoria persistente (auto-load):

- `~/.claude/projects/-Users-juanperez/memory/MEMORY.md` (índice)
- `~/.claude/projects/-Users-juanperez/memory/user_role.md`
- `~/.claude/projects/-Users-juanperez/memory/project_focus_data_layer.md`
- `~/.claude/projects/-Users-juanperez/memory/reference_finaiops_infra.md`
- `~/.claude/projects/-Users-juanperez/memory/feedback_backfill_script_bug.md`
- `~/.claude/projects/-Users-juanperez/memory/feedback_filter_philosophy.md` (nuevo)

Docs operacionales:

- `~/FOCUS/docs/operations/2026-05-11-finaiops-isolation.md` (postmortem completo + comandos de auditoría)
- Este archivo (`~/FinAiOps/docs/sessions/2026-05-11-finaiops-resume.md`)

Commits relevantes:

- En `~/FOCUS`: `2a676e7` (bug fix backfill), `dd7dae3` (postmortem doc).
- En `~/FinAiOps`: `08e0591` (floor monthly to first-of-month), `912627b` (filter philosophy fix — daily when filter set).
