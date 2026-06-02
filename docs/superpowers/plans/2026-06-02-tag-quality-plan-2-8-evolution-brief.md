# Plan 2.8 BRIEF — Evolución temporal de Cobertura (línea de tendencia)

**Fecha:** 2026-06-02
**Plan anterior:** [Plan 2.7.3 Copy corporativo](2026-06-02-tag-quality-plan-2-7-3-copy-corporate-brief.md)
**Tipo:** Feature nuevo. Sin Anthropic, sin DB nueva. Usa gold tables existentes.

## Pedido del cliente

> "pongamos un feature para ver la historia y la evolución de la etiqueta en el tiempo, algo así como evolución en línea de tendencia del etiquetado filtrable por mes, semana, día, año etc"

## Modelo conceptual

Gráfico de línea de tendencia de **Cobertura del contrato** y/o **Cobertura por key específica** a lo largo del tiempo. El cliente puede:

1. **Filtrar granularidad** (período de agregación): día / semana / mes / año.
2. **Filtrar rango** (cuánto histórico mostrar): último mes / 3 meses / 12 meses / todo.
3. **Filtrar key**: cobertura del contrato agregada (default) o una key específica del dropdown del Plan 2.6.
4. **Filtrar sub**: opcional, igual que en `/coverage`.

El gráfico muestra una línea con un punto por período. Eje X = tiempo (fechas). Eje Y = % de Cobertura.

## Decisión de datos

**Plan 2.8 usa gold tables existentes**, NO el job nightly de `tag_quality_runs` (esa es deuda más grande, Plan 6).

Las gold tables tienen historia por fecha:

- `monthly_spend_by_tag` (`billing_month`) — full history mensual.
- `daily_spend_by_tag` (`charge_period_start`) — últimos 35 días.

Combinando ambas:

- **Granularidad día/semana** → solo desde `daily_spend_by_tag` (35 días de historia).
- **Granularidad mes/año** → desde `monthly_spend_by_tag` (full history).

Esto es **read-only sobre tablas existentes**, sin requerir job nightly nuevo. Diferencia con Plan 6 (Historia completa): Plan 2.8 solo tiene Cobertura. Calidad/Compliance vendrían cuando exista el job nightly o las queries específicas (Plan 6 amplio).

## Cómputo

Por cada período (mes, semana, día, año):

- Para cada key requerida del contrato: cobertura = $ con value no vacío / $ total del período.
- Cobertura del contrato del período = promedio simple de Cobertura-key de keys requeridas (igual fórmula que Plan 2.6).
- Si se filtra por una key específica del dropdown: solo esa key.
- Si se filtra por sub: filtro WHERE en SQL.

Output esperado: lista de `{ periodLabel: string, periodStart: Date, cobertura: number | null }`.

## UI esperada

### Ubicación

Sub-pestaña dentro de `/tag-quality/coverage` o pestaña nueva separada (decidir en brainstorm corto al inicio de la sesión nueva).

Mi reco: **sub-pestaña dentro de coverage**, dado que es Cobertura en el tiempo. URL: `/tag-quality/coverage?view=evolution` o `/tag-quality/coverage/evolution`.

### Componentes

1. **Selector de granularidad** (toggle group): día / semana / mes (default) / año.
2. **Selector de rango**: último mes / últimos 3 meses (default) / últimos 12 meses / todo (cuando aplique).
3. **Selector de key**: dropdown reusado del Plan 2.6 (agregado del contrato por default + keys del dropdown).
4. **Filtro sub**: aplica desde el filtro global de la sección.
5. **Gráfico de línea**: usar Recharts (ya en deps). Punto por período. Hover con tooltip que muestra % + período + costo.
6. **KPIs comparativos** abajo: "Cobertura actual X% · vs. mes anterior +Y% · vs. inicio rango +Z%".

### Manejo de gaps

- Si un período NO tiene data (mes futuro, etc.): NO renderizar el punto.
- Si Cobertura del período es `null` (denominador 0): renderizar pero marcar como "—".

## Decisiones abiertas para brainstorm corto al inicio de la sesión nueva

3-5 intercambios MAX:

1. **Ubicación final**: sub-pestaña dentro de `/coverage` (mi reco) o nueva pestaña en el nav lateral "Evolución" o "Tendencias"?
2. **Default rango**: 3 meses (mi reco), 6 meses, 12 meses, todo.
3. **Default granularidad**: mes (mi reco) o semana.
4. **KPIs comparativos**: solo "vs mes anterior" o también "vs inicio rango"? ¿Qué métricas chicas mostrar bajo el gráfico?
5. **Stacked por sub** (multi-línea con una línea por sub): incluir en Plan 2.8 o diferir? Mi reco: diferir — agrega complejidad de UI sin valor claro hoy.
6. **¿Mostrar la Calidad como segunda línea cuando exista (Plan 2.9)?** Por ahora solo Cobertura.

## Cómputo SQL (referencia para el plan TDD)

Para granularidad mensual:

```sql
SELECT
  billing_month AS period_start,
  tag_key,
  SUM(CASE WHEN tag_value IS NOT NULL AND tag_value <> '' THEN billed_cost ELSE 0 END) AS cost_with_value,
  SUM(billed_cost) AS cost_total
FROM monthly_spend_by_tag
WHERE billing_month >= @start
  AND billing_month <= @end
  AND tag_key IN (<contract required keys>)
  [AND sub_account_id = @sub]
GROUP BY billing_month, tag_key
ORDER BY billing_month
```

Después en TS: pivot por `billing_month` + promedio simple de cobertura-key por período.

Para granularidad diaria/semanal: similar pero contra `daily_spend_by_tag` con `charge_period_start`, agrupando por week-start cuando es semanal.

Para granularidad anual: agrupar `monthly_spend_by_tag` por `YEAR(billing_month)`.

## Archivos esperados

### Server / queries

- `apps/web/src/lib/fabric/queries/tag-coverage-evolution.ts` (NEW) — funciones `getCoverageEvolutionMonthly/Weekly/Daily/Yearly`.
- `apps/web/src/server/services/tag-quality-evolution.ts` (NEW) — orquesta queries + cómputo TS del promedio simple por período.

### UI

- `apps/web/src/app/(dashboard)/tag-quality/coverage/_components/evolution-view.tsx` (NEW) — gráfico Recharts + controles.
- Modificar `apps/web/src/app/(dashboard)/tag-quality/coverage/page.tsx` para incluir el nuevo view (toggle entre vista actual y evolución).
- O `apps/web/src/app/(dashboard)/tag-quality/coverage/evolution/page.tsx` si va como ruta separada.

### Tests

- `apps/web/tests/unit/tag-coverage-evolution-query.test.ts`.
- `apps/web/tests/unit/evolution-view.test.tsx`.

## Smoke test post-deploy

1. Navegar a `/tag-quality/coverage` (o `/coverage/evolution`).
2. Default: ver línea de Cobertura del contrato, granularidad mensual, últimos 3 meses (~3 puntos).
3. Cambiar granularidad a "semana" → ver línea con puntos por semana de las últimas 4-5 semanas.
4. Cambiar key del dropdown a una específica → línea recalculada para esa key.
5. Filtrar por una sub → línea recalculada.
6. Si el contrato tiene Owner sin values usables: línea con puntos en "—" o gaps según política decidida en brainstorm.

## Prompt template

```
Vamos con Plan 2.8 — feature nuevo: gráfico de línea de tendencia de Cobertura del contrato en el tiempo, filtrable por granularidad (día/semana/mes/año), rango, key y sub.

Antes de cualquier acción, leé:
1. La memoria project_tag_quality_live_state.
2. El brief: docs/superpowers/plans/2026-06-02-tag-quality-plan-2-8-evolution-brief.md
3. Sección "Capa de datos" de docs/STATE.md (para entender qué hay en monthly_spend_by_tag y daily_spend_by_tag).

Brainstorm CORTO conmigo (3-5 intercambios MAX) para confirmar las 6 decisiones abiertas del brief (ubicación, default rango, default granularidad, KPIs, stacked, segunda línea). Después:

1. Actualizá la sección "Plans futuros" del spec maestro docs/superpowers/specs/2026-05-30-tag-quality-design.md con el nuevo modelo de evolución.
2. Escribí plan TDD en docs/superpowers/plans/2026-06-02-tag-quality-plan-2-8.md (~8-10 tareas).
3. Push origin main ANTES de EnterWorktree.
4. Ejecución subagent-driven en worktree aislado.
5. PR + merge + deploy + smoke.

NO TOCAR Calidad ni Anthropic. Solo Cobertura en el tiempo. Calidad-key se difiere a Plan 2.9.

Sin DB nueva — usa gold tables existentes (monthly_spend_by_tag full history, daily_spend_by_tag 35d).

Memorias críticas:
- feedback_worktree_baseref_local_commits_lost
- feedback_user_communication_style (no soy programador, tie everything to UI)
- project_tag_quality_live_state
- project_finaiops_commercial (copy corporativo)
```

## Roadmap actualizado

| Plan                                                                      | Status           |
| ------------------------------------------------------------------------- | ---------------- |
| 2.7.3 — Copy corporativo                                                  | NEXT             |
| **2.8 — Evolución temporal de Cobertura**                                 | Después de 2.7.3 |
| 2.9 — Calidad-key                                                         | Después          |
| 2.10 — Cobertura-value                                                    | Después          |
| 3 — Anthropic nightly + Calidad nivel 2                                   | Después          |
| 6 — Historia auditable completa (incluye Calidad/Compliance en el tiempo) | Lejos            |
