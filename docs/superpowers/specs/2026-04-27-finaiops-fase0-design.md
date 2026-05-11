# FinAiOps — Frontend Fase 0 (MVP single-tenant)

**Fecha:** 2026-04-27
**Autor:** juan.perez@ti724.com (con asistencia de Claude)
**Estado:** Spec aprobado, pendiente plan de implementación
**Scope:** Frontend Next.js sobre el data layer FOCUS existente, con tableros prefab + chat IA + análisis profundo de calidad de etiquetas. Single-tenant, lanzable en 4-8 semanas.

---

## 1. Contexto y motivación

El data layer FOCUS sobre Microsoft Fabric ya existe y expone vía SQL endpoint:

- 1 tabla silver desnormalizada (`silver_focus_cost`, ~95 columnas, granularidad un row por cargo).
- 9 tablas gold con agregaciones diarias y mensuales.
- Service Principal `sp_kpi_reader_test` con rol Viewer y credenciales en Key Vault `kv-kpi-platform` (secret `fabric-creds-test`).
- 3 subscriptions Azure (FinOps, 12K, CLIENTES-PRODUCCION) con 3 meses de historia.

Hoy no hay frontend. El usuario consulta los datos vía Azure Cost Management o SQL crudo. **FinAiOps** es un frontend dedicado, hibridado con IA, que cubre las 7 features del enunciado original:

1. Tableros prefab por defecto.
2. Filtros aplicables.
3. Análisis de tendencias.
4. Detección de anomalías.
5. Análisis de calidad de etiquetas.
6. Etiquetas propias que vuelven al producto sticky.
7. Chat con IA integrado que permite crear nuevos tableros.

### Scope de Fase 0

Este spec cubre **Fase 0 (single-tenant)**. Las features 1-5 y 7 se entregan completas. La feature 6 ("etiquetas propias sticky") se difiere a **Fase 0.5** porque requiere su propio diseño profundo (DSL de reglas, semántica temporal de overlays, taxonomías jerárquicas con `ltree`, enrichment layer con caché). Los tableros prefab que la habilitarían (vista por taxonomía, vista por business mapping en Tablero 5) salen ajustados en Fase 0 y se enriquecen en Fase 0.5.

### Roadmap completo (referencia)

| Fase                  | Scope                                                                                                                                                                                            | Spec                   |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------- |
| **Fase 0 (este doc)** | 6 de las 7 features. 5 tableros prefab + chat IA con creación de tableros. Single-tenant.                                                                                                        | Este documento         |
| **Fase 0.5**          | Etiquetas propias sticky (modalidades 1, 2, 3, 5: overlay, reglas, taxonomías, business mapping). Read-time enrichment.                                                                          | Brainstorming separado |
| **Fase 1**            | Multi-tenant asistido (selector de cliente, RLS, roles, SP por cliente). Tableros 6-9 (Commitments, Unit Economics, Marketplace, Invoice).                                                       | Brainstorming separado |
| **Fase 2**            | Chat IA agentico (modificar reglas/taxonomías vía chat con guardrails). Forecast + Recommendations cuando estén las fuentes de datos correspondientes (Azure Advisor, modelos forecast propios). | Brainstorming separado |
| **Fase 3**            | SaaS público (signup self-serve, billing del producto, compliance, multicloud).                                                                                                                  | Brainstorming separado |

### Persona primaria

**FinOps Practitioner** (framework FinOps Foundation oficial, 6 personas: FinOps Practitioner, Engineering, Finance, Leadership, Product, Procurement). El producto debe soportar las 6 eventualmente, pero los defaults del MVP están optimizados para el Practitioner: drill-downs técnicos hasta `resource_id`, queries custom, análisis profundo de tags, capacidad de compartir vistas con otras personas.

---

## 2. Decisiones de diseño (registro)

| #   | Decisión                  | Elección                                                                                                                   |
| --- | ------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| 1   | Filosofía del producto    | Híbrido — tableros prefab + chat IA siempre presente como command palette                                                  |
| 2   | Persona primaria          | FinOps Practitioner                                                                                                        |
| 3   | Modelo de tenancy destino | SaaS multi-tenant (Fase 3); Fase 0 es single-tenant                                                                        |
| 4   | Scope del spec            | Fase 0 (las 7 features menos sticky tags)                                                                                  |
| 5   | Etiquetas propias sticky  | Diferidas a Fase 0.5 con su propio brainstorming                                                                           |
| 6   | Tableros prefab Fase 0    | Overview, Cost Trends, Anomalies, Tag Quality (8 dimensiones, IA-asistido), Spending by App/Team                           |
| 7   | Capacidad chat IA         | Nivel C: Q&A + visualizaciones + crear tableros guardables (sin acciones agénticas)                                        |
| 8   | Stack frontend            | Next.js 15 (App Router) + React + TypeScript + Tailwind + shadcn/ui + Tremor                                               |
| 9   | Charts                    | Tremor (FinOps-friendly, KPI/Area/BarList/Treemap nativos)                                                                 |
| 10  | Persistencia OLTP         | Postgres en Azure Database for PostgreSQL Flexible Server                                                                  |
| 11  | ORM                       | Drizzle (SQL-first, integra con server actions)                                                                            |
| 12  | Driver Fabric             | mssql (Node) sobre el SQL endpoint existente                                                                               |
| 13  | LLM                       | Claude Sonnet 4.6 default + toggle Opus 4.7 para "deep analysis"; prompt caching del schema                                |
| 14  | Auth                      | NextAuth v5 + Azure AD provider + Drizzle adapter + allowlist de emails                                                    |
| 15  | Plataforma de deploy      | Azure Container Apps + Container Registry + Bicep                                                                          |
| 16  | Secrets                   | Dos Key Vaults: `kv-kpi-platform` (existente, scoped al secret `fabric-creds-test`) + `kv-finaiops` (nuevo, todo lo demás) |

---

## 3. Arquitectura general

```
┌─────────────────────────────────────────────────────────────────┐
│                      USUARIO (browser)                           │
│       Next.js 15 client (React + Tailwind + shadcn/ui)           │
└──────────────────────────┬──────────────────────────────────────┘
                           │ HTTPS
┌──────────────────────────┴──────────────────────────────────────┐
│              Next.js 15 server (App Router)                      │
│  ┌─────────────┬─────────────┬─────────────┬───────────────┐   │
│  │ Route       │ Server      │ Auth        │ AI route      │   │
│  │ Handlers    │ Actions     │ (NextAuth + │ handler       │   │
│  │ (REST API)  │ (mutations) │  Azure AD)  │ (streaming)   │   │
│  └──────┬──────┴──────┬──────┴─────────────┴───────┬───────┘   │
│         │             │                            │            │
│  ┌──────┴──────┐  ┌───┴──────────┐         ┌──────┴────────┐  │
│  │ FOCUS data  │  │ App state    │         │ Anthropic SDK │  │
│  │ adapter     │  │ adapter      │         │ (Claude       │  │
│  │ (mssql)     │  │ (Drizzle)    │         │  Sonnet 4.6)  │  │
│  └──────┬──────┘  └──────┬───────┘         └──────┬────────┘  │
└─────────┼────────────────┼────────────────────────┼────────────┘
          │ TDS (1433)     │ TLS (5432)             │ HTTPS
          ▼                ▼                        ▼
   ┌────────────┐    ┌──────────────┐       ┌─────────────┐
   │ Fabric SQL │    │ Postgres     │       │ Anthropic   │
   │ endpoint   │    │ Flex Server  │       │ API         │
   │ (read-only)│    │              │       │             │
   │            │    │ App state:   │       │ +prompt     │
   │ silver +   │    │ users, dash- │       │  caching    │
   │ gold tables│    │ boards,chats,│       │  del schema │
   │            │    │ tag_quality  │       │             │
   └─────┬──────┘    └──────┬───────┘       └─────────────┘
         │                  │
         │ MI scoped a      │ MI full vault
         │ fabric-creds-test│
         ▼                  ▼
   ┌──────────────┐   ┌──────────────┐
   │ kv-kpi-      │   │ kv-finaiops  │
   │ platform     │   │ (nuevo)      │
   │ (existente)  │   │              │
   └──────────────┘   └──────────────┘
```

### Componentes principales

1. **Next.js 15 app** desplegada en Azure Container Apps con managed identity.
2. **FOCUS data adapter** — pool `mssql` al SQL endpoint Fabric (read-only). Encapsula queries a `silver_focus_cost`, `daily_spend_fact`, `daily_anomaly_baseline`, `monthly_spend_by_tag`, `monthly_commitment`, etc.
3. **App state adapter** — Drizzle ORM sobre Postgres. Encapsula CRUD de dashboards, chats, tag-quality findings, saved filters, audit log.
4. **Auth** — NextAuth con Azure AD provider. Single-user en Fase 0, sesión guarda `userId` para preparar Fase 1.
5. **AI route handler** — endpoint streaming `/api/chat`. Recibe historial + contexto del tablero activo, llama a Claude con tool-use.
6. **Secrets** — credenciales leídas de Key Vault al arranque vía managed identity.

### Principios de diseño

- **Separación read/write**: ningún endpoint mezcla operaciones contra Fabric y contra Postgres en la misma transacción. Si necesita ambos, dos pasos con compensación si falla el segundo.
- **Pool de conexiones**: 1 pool mssql global (max 10 conn), 1 pool Postgres global (max 20 conn). Inicializados en `instrumentation.ts` para single instance por contenedor.
- **No state sensible en cliente**: chat-history y tableros viven en Postgres; el cliente solo guarda preferencias UI (tema, sidebar collapsed).

---

## 4. Modelo de datos Postgres

**Convenciones:**

- ORM Drizzle (SQL-first, migrations con `drizzle-kit`).
- Naming `snake_case` (consistente con FOCUS).
- IDs UUID v7 (sortable, mejor btree perf que v4).
- Timestamps `timestamptz default now()`.
- Preparación Fase 1: cada tabla tiene `owner_id` (FK a `users`); en Fase 1 se suma `tenant_id` + RLS.

### 4.1 Identidad (NextAuth)

| Tabla                                         | Propósito                           | Columnas clave                                                        |
| --------------------------------------------- | ----------------------------------- | --------------------------------------------------------------------- |
| `users`                                       | Perfil del usuario                  | `id`, `azure_oid`, `email`, `name`, `preferences (jsonb)`, timestamps |
| `accounts`, `sessions`, `verification_tokens` | NextAuth Drizzle adapter (estándar) | —                                                                     |

### 4.2 Tableros

| Tabla              | Propósito                                         | Columnas clave                                                                                                                                                                                        |
| ------------------ | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dashboards`       | Tablero (prefab del sistema o creado por usuario) | `id`, `owner_id`, `name`, `description`, `is_system (bool)`, `is_pinned`, `slug`, `default_filters (jsonb)`, `layout (jsonb)`, `archived_at`, timestamps                                              |
| `dashboard_charts` | Charts dentro de un tablero                       | `id`, `dashboard_id`, `chart_type`, `title`, `query_config (jsonb)`, `display_config (jsonb)`, `position (jsonb {x,y,w,h})`, `source (system\|user\|ai)`, `generated_chart_id (nullable)`, timestamps |

Los 5 tableros prefab se seedean con `is_system=true` al deploy. Cuando el usuario los modifica, se crea una copia personal.

### 4.3 Chat IA

| Tabla              | Propósito                                 | Columnas clave                                                                                                                               |
| ------------------ | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `conversations`    | Sesión de chat                            | `id`, `owner_id`, `title`, `active_dashboard_id (nullable)`, `archived_at`, timestamps                                                       |
| `messages`         | Turnos del chat (incluye tool_use blocks) | `id`, `conversation_id`, `role (user\|assistant\|tool)`, `content (jsonb)`, `token_usage (jsonb)`, `created_at`                              |
| `generated_charts` | Charts producidos por la IA               | `id`, `conversation_id`, `message_id`, `chart_type`, `query_config`, `display_config`, `sql_query`, `executed_at`, `dashboard_id (nullable)` |

### 4.4 Tag Quality

| Tabla                  | Propósito                                                                          | Columnas clave                                                                                                                                                                                                                                                                                                                                   |
| ---------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `consistency_findings` | Clusters detectados (algoritmo + IA). Persisten para review progresivo.            | `id`, `tag_key`, `scope_sub_account_id`, `scope_period_start`, `detected_at`, `detection_method`, `cluster_members (jsonb)`, `proposed_canonical`, `confidence`, `ai_rationale`, `estimated_impact_usd`, `user_decision (pending\|confirmed\|rejected\|modified)`, `user_canonical_override`, `user_decided_by`, `user_decided_at`, `user_notes` |
| `tag_quality_runs`     | Histórico de ejecuciones del análisis                                              | `id`, `scope`, `score`, `findings_count`, `executed_at`, `duration_ms`, `cost_usd`                                                                                                                                                                                                                                                               |
| `tag_validation_rules` | Configuración: tags requeridos, allowlist por key, naming regex, weights del score | `id`, `owner_id`, `tag_key`, `is_required`, `allowed_values (jsonb)`, `naming_regex`, `weight_in_score`, timestamps                                                                                                                                                                                                                              |

### 4.5 Filtros y vistas guardadas

| Tabla           | Propósito                       | Columnas clave                                                                                     |
| --------------- | ------------------------------- | -------------------------------------------------------------------------------------------------- |
| `saved_filters` | Combinación de filtros nombrada | `id`, `owner_id`, `name`, `scope ('global'\|'dashboard:<id>')`, `filter_state (jsonb)`, timestamps |

### 4.6 Audit log

| Tabla       | Propósito                         | Columnas clave                                                                                                                        |
| ----------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `audit_log` | Trail de cambios (no de lecturas) | `id`, `user_id`, `entity_type`, `entity_id`, `action ('create'\|'update'\|'delete')`, `before (jsonb)`, `after (jsonb)`, `created_at` |

Retención: 6 meses. Volumen bajo (cambios de configuración, no queries).

### 4.7 Decisiones explícitas

- **Sin soft-delete genérico**. Solo `archived_at` en `dashboards` y `conversations`.
- **`is_system` flag** en lugar de tablas separadas para tableros prefab vs custom.
- **`generated_charts` separada de `dashboard_charts`** porque un chart de la IA puede existir sin estar pineado (queda vivo en la conversación).

---

## 5. Tableros prefab del MVP

### 5.1 Navegación global

```
┌──────────────────────────────────────────────────────────────────────┐
│ TopBar:  [Logo]   [filtros globales activos: ▾chips]      [👤 user] │
├─────────────┬────────────────────────────────────────┬──────────────┤
│             │                                         │              │
│ Sidebar     │   <Tablero activo>                      │ Chat IA      │
│             │                                         │ (drawer      │
│ ▸ Overview  │   ┌──────────┐  ┌──────────┐            │  togglable)  │
│ ▸ Trends    │   │ Chart 1  │  │ Chart 2  │            │              │
│ ▸ Anomalies │   ├──────────┤  └──────────┘            │              │
│ ▸ Tag       │   │ Chart 3  │                          │              │
│   Quality   │   └──────────┘                          │              │
│ ▸ Spend by  │                                         │              │
│   App       │                                         │              │
│ ─────────── │                                         │              │
│ Mis tableros│                                         │              │
│ ▸ ERP       │                                         │              │
│ ▸ AKS prod  │                                         │              │
│ + Nuevo     │                                         │              │
│ ─────────── │                                         │              │
│ ▸ Filtros   │                                         │              │
│   guardados │                                         │              │
└─────────────┴────────────────────────────────────────┴──────────────┘
```

- **Sidebar collapsible** (xl: expandido; md: rail; mobile: drawer).
- **TopBar** con chips de filtros globales activos (sub_account, fecha range, currency).
- **Chat panel** toggleable (Cmd+J abrir; Cmd+Shift+K nueva conversación). Cuando abierto, tablero comprime a 70%.
- **Estado de filtros en URL** (`?sub=...&from=...&to=...`) — shareable, browser back funciona.

### 5.2 Tablero 1 — Overview

**Propósito:** primera pantalla cuando aterrizás. Responde "¿cómo vamos este mes?".

**Charts:**

- KPI row (4 tiles): `Total mes en curso (USD)` | `vs mes anterior` (delta + sparkline) | `# anomalías abiertas` | `% cobertura de tags`.
- Big chart: gasto diario últimos 90 días, área apilada por `service_category`. Marca anomalías con dots rojos.
- Top 10 servicios del mes (BarList Tremor).
- Top 5 movers MoM (mayores crecimientos absolutos).

**Filtros default:** sub = "Todas", date = "Mes en curso", currency = "USD".

**Drill-downs:** click en servicio → Trends prefiltrado. Click en anomalía → Anomalies prefiltrado.

**Queries:** `monthly_spend_fact`, `daily_spend_fact`, `daily_anomaly_baseline`, `monthly_spend_by_tag`.

### 5.3 Tablero 2 — Cost Trends

**Propósito:** análisis de gasto en el tiempo con drill-down completo.

**Charts:**

- Time-series principal: línea/área de gasto. Toggle granularidad (día/semana/mes). Toggle stack-by (`service_name`, `service_category`, `sub_account_name`, `region`, `charge_category`).
- Tabla detalle: una fila por dimensión seleccionada con totales, promedio y tendencia (sparkline).
- Comparador: superpone período anterior (línea punteada) para visualizar MoM/YoY.

**Filtros default:** date = "Últimos 90 días", granularidad = "día".

**Filtros aplicables:** sub_account, service, region, resource_group, currency, charge_category. Multi-select. Persistencia URL.

**Queries:** `daily_spend_fact` y `monthly_spend_fact` (la app elige según granularidad).

### 5.4 Tablero 3 — Anomalies

**Propósito:** revisar outliers detectados, priorizarlos.

**Charts:**

- Tabla principal: anomalías ordenadas por `z_score` desc. Columnas: fecha, sub, servicio, gasto del día, baseline 30d, z-score, severity (low/medium/high calculada en frontend), estado (open/dismissed).
- Mini-chart por fila (expandible): time-series del recurso/servicio con baseline + banda de confianza.
- Filtros laterales: severity, sub_account, service, fecha.

**Acciones (Fase 0):** marcar anomalía como "dismissed" (UI-only state, persistido en `audit_log` con `entity_type='anomaly'`). NO edición/anotación libre — esa es la modalidad 4 que excluimos del scope sticky.

**Filtros default:** date = "Últimos 7 días", severity = "high+medium".

**Queries:** `daily_anomaly_baseline` (ya viene con `is_anomaly` flag y `z_score`).

### 5.5 Tablero 4 — Tag Quality (expandido)

Es el tablero más rico del MVP, con 8 dimensiones de calidad y asistencia IA. **Cubre el 90% del valor diferenciador en Fase 0** (las features sticky para la remediación llegan en Fase 0.5).

#### 5.5.1 Modelo de calidad

| #   | Dimensión                        | Qué mide                                                                                           | Detección                                                         |
| --- | -------------------------------- | -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| 1   | **Cobertura**                    | % recursos / costo con tag clave presente                                                          | Determinística sobre `monthly_spend_by_tag` (bucket `_untagged_`) |
| 2   | **Consistencia**                 | Variaciones del mismo concepto: `Prod`/`prod`/`PROD`/`Prd`/`Production`. Typos, case, separadores. | **IA + algoritmo** — clustering Levenshtein + LLM refinement      |
| 3   | **Alineación al negocio**        | Valores corresponden a entidades reales                                                            | Comparación contra catálogo + patrones genéricos                  |
| 4   | **Especificidad**                | Tags vacíos/placeholder (`test`, `tbd`, `null`, single-char)                                       | Lista de patrones + IA                                            |
| 5   | **Completitud del set**          | Recursos con `Application` pero sin `Environment`                                                  | Determinística contra set de tags requeridos                      |
| 6   | **Drift / Staleness**            | Recursos que perdieron tags o cambiaron sin razón                                                  | Comparación temporal entre meses                                  |
| 7   | **Sprawl**                       | Cardinality alta (`Owner` con 500 valores únicos)                                                  | Conteo + thresholds configurables                                 |
| 8   | **Naming convention compliance** | Estándar de la org (lowercase + dash, prefijos)                                                    | Reglas regex configurables                                        |

**Tag Quality Score (0-100):** compuesto con pesos configurables por dimensión. Aparece en KPI top y en sidebar como métrica de gobernanza.

#### 5.5.2 Layout (tabs)

```
┌─ Tab bar: [Overview] [Cobertura] [Consistencia] [Alineación] [Tendencias] [Plan IA]
├─ Filtros: [tag key: Application ▾] [sub: Todas ▾] [mes: Abril ▾]
└─ Contenido del tab activo
```

##### Tab 1 — Overview

- KPI row (5 tiles): Tag Quality Score | % cobertura por costo | % cobertura por #recursos | # variaciones detectadas | $ unallocated.
- Quick wins (panel IA): top 3 acciones recomendadas con estimación de impacto. Ej: _"Consolidar 7 variaciones de 'Production' → recuperás visibilidad sobre $12.4K/mes"_.

##### Tab 2 — Cobertura

- KPIs por costo, por recursos, por sub.
- Heatmap **service_category × tag_key** con drill a recursos faltantes.
- BarList por sub_account.
- Tabla detalle con acciones: `[Exportar CSV]`, `[Copiar resource_ids]`.
- Pareto chart: "el 80% del costo unallocated viene de estos servicios".

##### Tab 3 — Consistencia (IA-asistido)

**Tab más diferenciador.** Pipeline en 4 pasos:

1. **Recolección** (SQL determinístico, ~50ms): por cada `tag_key`, listar `(value, count, $)` desde `monthly_spend_by_tag`.
2. **Pre-clustering algorítmico** (TS, ~100ms): para cada par (a,b), comparar `normalize(a)==normalize(b)` (case + separadores) y `levenshtein(a,b)/max(|a|,|b|) < 0.25`. Pre-cluster los obvios.
3. **Refinamiento IA** (Claude Sonnet 4.6, ~2s): por cada cluster pre-detectado, confirmar si son el mismo concepto, sugerir canonical, estimar confidence 0-100. Para tag_keys con cardinality < 100, pasar la lista completa para detectar clusters semánticos no obvios (ej. `backend`/`api`/`service`).
4. **Persistencia**: `consistency_findings` con review progresivo del usuario.

**División de trabajo:**

- Algoritmo (sin LLM) maneja ~70% del problema: case, separadores, typos cortos.
- IA maneja: validación de falsos positivos (`client-a` vs `client-b` no son lo mismo aunque Levenshtein bajo), detección semántica, selección de canonical, rationale legible.

**Edge cases protegidos:**

- `client-a` / `client-b` → IA detecta sufijos identificadores únicos, confidence baja.
- `prod-us` / `prod-eu` → IA detecta sufijos regionales, los marca como intencionalmente distintos.
- Confidence < 80% → finding queda `pending`, no se sugiere acción automática.

**UI del cluster:**

```
┌─────────────────────────────────────────────────────────────────┐
│ ⚠ Application — 7 variaciones probables (confidence 94%)        │
│ Sugerido canonical: Production                                   │
│ Impacto estimado: $12,530/mes en visibility recuperada            │
│                                                                  │
│ ┌──────────────┬──────────┬─────────┐                            │
│ │ Variant      │ Recursos │ Costo   │                            │
│ ├──────────────┼──────────┼─────────┤                            │
│ │ production   │      342 │ $8,200  │ ← más usado                 │
│ │ Production   │       89 │ $2,100  │                            │
│ │ prod         │       45 │ $1,400  │                            │
│ │ Prod         │       23 │ $   500 │                            │
│ │ PROD         │       12 │ $   200 │                            │
│ │ Prd          │        4 │ $    80 │                            │
│ │ produccion   │        2 │ $    50 │                            │
│ └──────────────┴──────────┴─────────┘                            │
│                                                                  │
│ 💬 IA: "Variaciones obvias por case y typos; 'produccion' es      │
│   traducción al español. 'Production' es el más explícito y      │
│   aparece como segunda forma más común."                         │
│                                                                  │
│ [✓ Confirmar y marcar para Fase 0.5]                              │
│ [✏ Editar canonical]                                              │
│ [✗ Rechazar (no son el mismo concepto)]                           │
│ [⏸ Pendiente — revisar después]                                   │
└──────────────────────────────────────────────────────────────────┘
```

**Acción Fase 0:** flagging — guardar decisión del usuario en `consistency_findings`. NO remediación.
**Acción Fase 0.5+:** un click crea automáticamente la regla (modalidad 2): "if `Application IN [variantes]` then assign `Application = Production`".

**Costo LLM:**

- Cardinalities típicas: 5-50 valores únicos por tag_key importante.
- Filtrado previo: tag_keys con cardinality < 5 no necesitan análisis. Cardinality > 500 → top 50 al LLM.
- ~10-30 LLM calls por corrida nightly. ~$0.05-0.20/día con prompt caching.

##### Tab 4 — Alineación / Validez

Cubre las dimensiones **3 (Alineación al negocio)**, **4 (Especificidad)**, **5 (Completitud del set)**, **7 (Sprawl)** y **8 (Naming convention compliance)**.

- Tag values placeholder/genéricos (`tbd`, `test`, `null`, `temp`, GUIDs, single-char) ranqueados por costo afectado.
- Tag set incompleto: recursos con `Application` pero sin `Environment` (configurable vía `tag_validation_rules`).
- Sprawl alerts: tag keys con > N valores únicos (threshold configurable, default 50).
- Catálogo opcional: si el usuario configura allowlist (ej. `Environment IN ['prod','stage','dev','test']`), reportar out-of-list.
- Naming convention: regex configurables por tag key (lowercase, dash separator, prefijos). Recursos no compliant ranqueados.

##### Tab 5 — Tendencias

Cubre las dimensiones **6 (Drift / Staleness)** y la evolución temporal de las demás.

- Coverage % en el tiempo (línea: por costo y por #recursos).
- Tag Quality Score en el tiempo.
- # variaciones / # placeholders en el tiempo.
- Drift: recursos que perdieron tags entre meses, o cuyos valores cambiaron sin razón documentada.
- Detección de eventos: "spike de _untagged_ el 3 de marzo — 12 nuevos recursos sin tag".

##### Tab 6 — Plan IA

Prompts abiertos. La IA usa las tools del chat principal + `compute_tag_quality_findings(scope, dimension)`.

Ejemplos:

- _"¿Cuál es mi mayor problema de gobernanza ahora?"_
- _"¿Qué arreglo primero por impacto?"_
- _"Plan de tagging para subir score 20 puntos en Q2."_
- _"¿Hay tags que ya no se usan?"_

#### 5.5.3 Pipeline de cómputo

- **On-demand** (al abrir tab): cardinalities < 1000 → respuesta < 5s.
- **Pre-computed** (job nightly post Fabric refresh, ~07:00 UTC): persistencia en `tag_quality_runs` y `consistency_findings`.

### 5.6 Tablero 5 — Spending by App / Team

**Propósito:** asignación: "¿cuánto está gastando cada aplicación / equipo?". Vista que el Practitioner comparte con Engineering Leaders y Finance.

**Charts:**

- Treemap: gasto por valor de tag (configurable). Tamaño = $ del mes. Color = delta MoM.
- Tabla resumen: una fila por valor con $ mes, $ mes anterior, delta %, # recursos, top servicio.
- Selector de "vista" (Fase 0): `Application (tag)` | `Environment (tag)` | `<otra tag key disponible>`. **En Fase 0.5 se suman**: `Cost Center (mapping)` | `Team (mapping)` | `Taxonomía: <nombre>`.

**Filtros default:** mes en curso, vista = "Application".

**Queries:** `monthly_spend_by_tag`.

### 5.7 Patrón compartido

- Cada tablero define charts vía `dashboard_charts` (forma genérica). El "código" del tablero prefab no es JSX a medida — son rows de DB seedeadas.
- El usuario puede personalizar tableros prefab (mover, ocultar, agregar charts); cambios se persisten en su copia personal del system dashboard al primer cambio.

---

## 6. Chat IA

### 6.1 Flujo

```
Usuario: "¿Cuánto gastamos en Storage en CLIENTES-PROD el último trimestre?"
         │
         ▼
Server /api/chat (route handler streaming)
   1. Carga contexto: conversación reciente (últimos 20 turnos),
      tablero activo, schema gold (cached).
   2. Llamada a Claude Sonnet 4.6 con tools.
   3. Loop de tool-use:
      a. Modelo llama `run_focus_query` con SQL.
      b. Server valida SQL (parser, whitelist, limits).
      c. Server ejecuta contra Fabric, retorna rows.
      d. Modelo llama `propose_chart` con type=line.
      e. Modelo genera narrativa final.
   4. Streaming al cliente.

Usuario ve:
   "Storage en CLIENTES-PROD pasó de $4.2K a $7.1K entre feb y abr 2026
    (un 69% de aumento). El salto principal fue marzo→abril:"
   [Chart line: Storage cost en CLIENTES-PROD, feb-abr 2026]
   [📌 Pin to dashboard | 🔄 Refinar | 📋 Ver SQL]
```

### 6.2 Tools disponibles

| Tool                                             | Propósito                                                                                 | Contra qué corre                    |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------- | ----------------------------------- |
| `run_focus_query(sql, label)`                    | SELECT contra Fabric                                                                      | SQL endpoint Fabric (read-only)     |
| `run_app_query(sql, label)`                      | SELECT contra Postgres                                                                    | Postgres                            |
| `propose_chart(query_label, chart_type, config)` | Renderizar resultado anterior. `chart_type` ∈ `line\|bar\|area\|pie\|table\|kpi\|treemap` | Frontend (Tremor)                   |
| `save_chart_to_dashboard(chart_id, target)`      | Pinear chart. `target='existing:<id>'` o `target='new:<name>'`                            | Postgres                            |
| `compute_tag_quality_findings(scope, dimension)` | Pipeline Tag Quality                                                                      | Mix Fabric + Postgres + LLM interno |
| `list_dashboards()`                              | Listar tableros del usuario                                                               | Postgres                            |
| `read_dashboard(id)`                             | Leer config de tablero                                                                    | Postgres                            |

**Sin tool de "modificar" en Fase 0.** Modificar reglas/taxonomías/mappings vía chat se introduce en Fase 0.5/1 con guardrails extra (confirmación, rollback, audit).

### 6.3 Guardrails SQL

Pipeline antes de ejecutar `run_focus_query` o `run_app_query`:

1. **Parser** (`node-sql-parser`): si AST contiene cualquier nodo distinto de `SELECT`, `WITH`, `JOIN`, `WHERE`, `GROUP BY`, `ORDER BY`, `LIMIT` → reject.
2. **Whitelist de tablas/vistas**: solo nombres conocidos (`silver_focus_cost`, `daily_spend_fact`, `daily_anomaly_baseline`, `monthly_*`, `v_focus_cost` para Fabric; tablas de la app para Postgres). Nombres distintos → reject.
3. **No funciones peligrosas**: bloquear `xp_cmdshell`, `OPENROWSET`, `OPENQUERY`, UDFs no whitelisted.
4. **Inyección de límites**: server agrega `OPTION (MAXDOP 4)` y `TOP 100000` envolvente si query no tiene LIMIT. Timeout 30s.
5. **Logging**: cada query a `audit_log` con `entity_type='query'`.

Si SQL inválido, tool retorna error estructurado y modelo reintenta (loop interno máx 3 intentos antes de abortar).

### 6.4 Contexto y prompt caching

**System prompt** (cached, ~3-4K tokens):

- Identidad: "Asistente FinOps que ayuda al Practitioner."
- Schema gold detallado: cada tabla con columnas, tipos, semántica, ejemplos.
- Convenciones del data layer: snake*case, `\_untagged*`, multi-currency, `sub_account_id` como discriminador.
- Estilo: conciso, números concretos, sugerir charts cuando aplique, citar la query.

**User context** (no cached, ~500-2K tokens):

- Últimos 20 turnos (truncados si largos).
- Tablero activo: nombre, filtros aplicados, charts visibles (resumen).
- Filtros globales activos.

**Cache TTL**: 5 minutos rolling — coincide con TTL del prompt cache de Anthropic.

**Cost target**: < $1/día para uso intenso (50-100 turnos). Con caching, ~$0.30-0.50.

### 6.5 Modelo

- **Default: Claude Sonnet 4.6** (`claude-sonnet-4-6`).
- **"Deep analysis": Claude Opus 4.7** (`claude-opus-4-7`) — toggle "🧠 Análisis profundo" para preguntas complejas, multi-step reasoning, generación de plan.
- Selección manual; sin auto-routing inicial.

### 6.6 Persistencia

- `conversations`: title auto-generada del primer mensaje, `active_dashboard_id`.
- `messages`: cada turno con `role`, `content` (jsonb soporta tool_use/tool_result), `token_usage` (jsonb).
- `generated_charts`: cada chart producido. Si se pinea (`save_chart_to_dashboard`), se crea `dashboard_charts` que referencia.

**Lifecycle:**

- Auto-creadas al primer mensaje.
- Archivable (`archived_at`) — desaparece del sidebar pero persiste.
- Sin auto-eliminación. Retención indefinida en Fase 0.

### 6.7 UX

- **Streaming token-by-token** vía Anthropic SDK.
- **Tool calls visibles**: `🔍 Buscando data...`, `📊 Armando chart...`.
- **Citations**: cada chart tiene botón `[📋 Ver SQL]` collapsible.
- **Refinamiento inline**: bajo cada chart, mini-input "refinar".
- **Errores**: si query falla 3 veces, modelo explica concretamente.
- **Slash commands**: `/dashboard <nombre>`, `/explain`, `/clear`.

### 6.8 NO en Fase 0

- ❌ Memoria cross-session.
- ❌ Voice input.
- ❌ Multi-modal (subir screenshots).
- ❌ Compartir conversaciones.
- ❌ Notificaciones push.

---

## 7. Filtros, estado de UI, navegación

### 7.1 Taxonomía de filtros

**Globales** (TopBar, viajan entre tableros):

| Filtro             | Tipo            | Default        |
| ------------------ | --------------- | -------------- |
| `sub_account_id`   | multi-select    | "Todas"        |
| `date_range`       | preset + custom | "Mes en curso" |
| `billing_currency` | single          | "USD"          |

**Locales** (varían por tablero):

| Tablero         | Filtros locales                  |
| --------------- | -------------------------------- |
| Overview        | (ninguno)                        |
| Trends          | granularidad, dimensión de stack |
| Anomalies       | severity, status, z_score min    |
| Tag Quality     | tag_key activo, tab activo       |
| Spending by App | vista (tag key)                  |

Globales se aplican automáticamente cuando aplican; user puede sobreescribir localmente; al navegar, globales vuelven al estado original.

### 7.2 Fuente de verdad

| Capa                     | Qué guarda                      | Persistencia           |
| ------------------------ | ------------------------------- | ---------------------- |
| URL querystring          | Filtros activos                 | Por sesión (shareable) |
| Postgres `saved_filters` | Combinaciones con nombre        | Permanente             |
| localStorage             | Preferencias UI (sidebar, tema) | Permanente local       |

**Library**: `nuqs` (Next.js URL state, typesafe, server+client).

### 7.3 URL patterns

```
/                                               → /dashboards/overview
/dashboards/overview?subs=fin&from=...&cur=USD
/dashboards/<slug-or-id>
/dashboards/<id>/charts/<chart-id>
/chat
/chat/<conv-id>
/settings/
/admin/
```

Filtros encoded como `?subs=a,b&from=2026-01-01&to=...`. Multi-values por coma. Fechas ISO.

### 7.4 Sincronización tablero ↔ chat

- Chat conoce contexto: tablero activo, filtros, charts visibles → inyectado en system prompt como `current_view`.
- Si IA genera chart con filtros distintos a los del tablero, lo declara: _"(este chart ignora el filtro de sub porque preguntaste por todas)"_.

### 7.5 Command palette (Cmd+K)

Búsqueda fuzzy con `cmdk` (lib usada por shadcn/ui). Lista tableros prefab + custom + acciones + conversaciones recientes.

### 7.6 Atajos de teclado

| Combo                 | Acción                    |
| --------------------- | ------------------------- |
| `⌘+K`                 | Command palette           |
| `⌘+1`...`⌘+5`         | Saltar a tablero prefab N |
| `⌘+⇧+K`               | Nueva conversación        |
| `⌘+/`                 | Foco en filtro fecha      |
| `⌘+S`                 | Guardar vista             |
| `⌘+\`                 | Toggle sidebar            |
| `⌘+J`                 | Toggle chat               |
| `Esc`                 | Cerrar modal/chat         |
| `?`                   | Overlay de atajos         |
| `g` luego `o/t/a/q/s` | Goto tablero (vim-style)  |

### 7.7 Layout responsive

| Breakpoint | Sidebar         | Chat panel           |
| ---------- | --------------- | -------------------- |
| ≥1280      | Expandido       | Side-by-side (70/30) |
| 768-1279   | Rail expandible | Overlay drawer       |
| <768       | Bottom nav      | Full-screen modal    |

### 7.8 Theme

Modo claro / oscuro / sistema (shadcn defaults). Persistido en localStorage. Sin custom branding en Fase 0.

### 7.9 NO en Fase 0

- ❌ Filtros compartidos entre usuarios (Fase 1).
- ❌ Filtros booleanos avanzados (AND implícito).
- ❌ Notificaciones in-app.
- ❌ Editor visual del layout (drag & drop). Mover charts vía botones.

---

## 8. Auth, secrets, deployment, observability

### 8.1 Auth

**Stack**: NextAuth v5 + Azure AD (Microsoft Entra) + Drizzle adapter sobre Postgres.

**Configuración:**

- **Tenant**: Azure AD corporativo (`tenantId` del Key Vault).
- **App registration**: redirect `https://finaiops.<dominio>/api/auth/callback/azure-ad`. Permission `email + openid + profile`.
- **Session storage**: Postgres (no JWT-only) — permite invalidar server-side y prepara multi-tenant.
- **Auto-provisioning**: si `azure_oid` no existe en `users`, se crea row. **Allowlist** de emails (`AUTH_ALLOWED_EMAILS=...`) restringe entrada en Fase 0.

### 8.2 Secrets — dos Key Vaults

**Decisión**: separación de blast radius con vault propio del frontend + reuso scoped del vault del data layer.

| Vault             | Existente/Nuevo        | Contenido                                                                                      | Permiso del Container App                                                             |
| ----------------- | ---------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `kv-kpi-platform` | Existente (data layer) | `fabric-creds-test`                                                                            | Rol `Key Vault Secrets User` **scoped al secret específico** (RBAC a nivel de secret) |
| `kv-finaiops`     | Nuevo                  | `postgres-connection-string`, `anthropic-api-key`, `nextauth-secret`, `azure-ad-client-secret` | Rol `Key Vault Secrets User` (full vault)                                             |

**Razones:**

- `fabric-creds-test` es del data layer; lo crea/rota/gobierna ese equipo.
- Secretos del frontend son del frontend; aislamiento de blast radius.
- Multi-tenant Fase 1: secretos por cliente irán en `kv-finaiops` (o en vaults por cliente). `kv-kpi-platform` queda limpio.

**Cargador**: `lib/secrets.ts` ejecutado en `instrumentation.ts`. Fail-fast si falta cualquier secret.

**Desarrollo local**: `.env.local` con valores de dev (gitignoreado). `pnpm dev:setup` descarga secrets de Key Vault (requiere `az login`).

**Rotación**: SP de Fabric rota según política del data layer; Anthropic key rota manualmente.

### 8.3 Deployment

**Plataforma**: Azure Container Apps.

**Pipeline GitHub Actions**:

- PR: `pnpm typecheck && pnpm lint && pnpm test && pnpm build`
- Main: build → push a ACR → `az containerapp update` (rolling).

**Container Registry**: ACR Basic SKU.

**Environments**:

- `dev`: local, no deployed.
- **`prod`**: único deployed en Fase 0.
- `staging`: agregar en Fase 0.5.

**Build**: Dockerfile multistage con `output: 'standalone'` (~150 MB).

**Networking**:

- Container App con ingress público HTTPS (cert managed).
- **Egress hacia Fabric**: agregar IP egress del Container App a firewall de workspace Fabric.
- **Egress hacia Postgres**: Postgres Flex con Private Endpoint en VNet compartida.
- **Egress hacia Anthropic**: HTTPS estándar.

**Domain**: `finaiops.<tu-dominio>.com`. Cert managed.

**Scaling**: KEDA, 1-3 replicas, 0.5-1 vCPU, 1-2 GB RAM. Single replica suficiente para Fase 0; min=1 evita cold start.

### 8.4 Observability

**Logs estructurados** (pino → Log Analytics):

- Cada request: método, ruta, status, duración, user_id, request_id.
- Cada query Fabric: SQL, label, duración, rows.
- Cada call Anthropic: model, input_tokens, cache_read/creation_tokens, output_tokens, duración.
- Errores: stack + contexto.

**Metrics** (Application Insights):

- HTTP latency p50/p95/p99.
- Fabric/Postgres query latency.
- Anthropic API latency + token usage por día/usuario.
- Cache hit rate (in-memory LRU).

**Errors**: App Insights / Sentry opcional. Source maps subidos en build.

**Health endpoint** `/api/health`:

```json
{
  "status": "healthy",
  "checks": { "fabric": "ok", "postgres": "ok", "anthropic": "ok", "key_vault": "ok" },
  "version": "1.0.3",
  "uptime_s": 12834
}
```

### 8.5 Costos estimados Fase 0

| Item                                                 | USD/mes             |
| ---------------------------------------------------- | ------------------- |
| Container Apps (1-2 replicas, 1 vCPU / 2 GB)         | $30-60              |
| Postgres Flex Server B1ms                            | $15-25              |
| Container Registry Basic                             | $5                  |
| Key Vault (dos vaults, ops)                          | <$1                 |
| App Insights / Log Analytics (10 GB/mo)              | $10-20              |
| Anthropic Claude (Sonnet 4.6, caching, ~50 conv/día) | $15-40              |
| Bandwidth + DNS                                      | $5                  |
| **Total estimado**                                   | **$80-160 USD/mes** |

Fabric capacity ya pago aparte. Cold start de Container App a `min=0` ahorra ~$30/mes con trade-off de 5s en primer request.

### 8.6 NO en Fase 0

- ❌ Multi-region / DR.
- ❌ WAF / DDoS extra (lo que trae Container Apps default).
- ❌ Rate limiting per-user.
- ❌ Backups custom (defaults Azure Flex con 7-day retention).
- ❌ Compliance certifications (Fase 3).

---

## 9. Estructura del repo, testing, DoD

### 9.1 Estructura

Monorepo `pnpm workspaces`:

```
FinAiOps/
├── apps/web/                       # Next.js app
│   ├── src/
│   │   ├── app/
│   │   │   ├── (dashboard)/
│   │   │   │   ├── overview/
│   │   │   │   ├── trends/
│   │   │   │   ├── anomalies/
│   │   │   │   ├── tag-quality/
│   │   │   │   ├── spending/
│   │   │   │   └── dashboards/[id]/
│   │   │   ├── chat/[[...id]]/
│   │   │   ├── api/
│   │   │   │   ├── auth/[...nextauth]/
│   │   │   │   ├── chat/route.ts
│   │   │   │   └── health/route.ts
│   │   │   └── (auth)/sign-in/
│   │   ├── components/
│   │   │   ├── ui/
│   │   │   ├── charts/
│   │   │   ├── filters/
│   │   │   ├── chat/
│   │   │   └── layout/
│   │   ├── lib/
│   │   │   ├── secrets.ts
│   │   │   ├── fabric/{pool.ts, queries/}
│   │   │   ├── postgres/{client.ts, schema/, queries/}
│   │   │   ├── anthropic/{client.ts, tools/, prompts/}
│   │   │   ├── auth/
│   │   │   ├── tag-quality/
│   │   │   └── utils/
│   │   ├── server/
│   │   │   ├── actions/
│   │   │   └── services/
│   │   └── instrumentation.ts
│   ├── tests/{unit/, integration/, e2e/}
│   ├── drizzle/
│   ├── Dockerfile
│   └── next.config.ts
├── packages/                       # placeholder Fase 1+
├── infra/
│   ├── container-app.bicep
│   ├── postgres.bicep
│   ├── key-vault-finaiops.bicep
│   └── role-assignments.bicep
├── .github/workflows/{pr.yml, deploy.yml}
├── docs/superpowers/specs/
├── scripts/{seed-dashboards.ts, dev-setup.sh, pull-secrets.sh}
├── pnpm-workspace.yaml
└── README.md
```

### 9.2 Testing

| Capa        | Herramienta             | Alcance                                                                                                                 | Run                          |
| ----------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| Unit        | Vitest                  | SQL parser/whitelist, Tag Quality calculators, filter URL encoders, prompt builders, query builders                     | Cada PR                      |
| Integration | Vitest + testcontainers | Postgres adapter (real testcontainer), Fabric adapter (mock), tools del LLM contra adapters mock, NextAuth con IDP mock | Cada PR                      |
| E2E         | Playwright              | Login → cada tablero → filtros → chat (1 query simple) → pin chart                                                      | Pre-deploy                   |
| LLM evals   | Custom runner           | ~30 preguntas con outputs esperados (tool calls + chart shape + entities)                                               | Pre-release manual + nightly |
| Smoke prod  | Playwright              | Health → login → overview → 1 chat query                                                                                | Post-deploy                  |

**Coverage target**: >70% en `lib/` y `server/services/`.
**LLM evals threshold**: 80% pass bloquea release.

### 9.3 DoD del MVP — Fase 0 lanzable

#### Por feature

**1. Tableros prefab**

- [ ] 5 tableros renderan con data real
- [ ] Seed script crea los 5 con charts default
- [ ] Drill-downs entre tableros funcionan
- [ ] Tema claro/oscuro

**2. Filtros**

- [ ] Filtros globales (sub, fecha, currency)
- [ ] Filtros locales por tablero
- [ ] URL state sincronizado
- [ ] Saved filters CRUD

**3. Tendencias**

- [ ] Granularidad día/semana/mes
- [ ] Stack-by configurable
- [ ] Comparador período anterior

**4. Anomalías**

- [ ] Ranking por z-score
- [ ] Mini-chart expandible
- [ ] Severity calculada y filtrable
- [ ] Acción "dismiss" persistida

**5. Tag Quality** (8 dimensiones)

- [ ] Tag Quality Score 0-100
- [ ] Cobertura, Consistencia, Alineación, Especificidad, Completitud, Drift, Sprawl, Naming
- [ ] Pipeline Consistencia (algoritmo + LLM) nightly + on-demand
- [ ] `consistency_findings` persisten, confirmable/rechazable
- [ ] Tab Plan IA con prompts abiertos

**6. ~~Sticky tags~~** → Fase 0.5

**7. Chat IA**

- [ ] 7 tools implementadas
- [ ] Streaming
- [ ] SQL guardrails (parser, whitelist, limits)
- [ ] Persistencia de conversaciones + generated_charts
- [ ] Toggle Sonnet/Opus
- [ ] Citations
- [ ] Pin to dashboard / Save as new

#### Cross-cutting

- [ ] Auth Azure AD + allowlist enforced
- [ ] Health endpoint operativo
- [ ] Logs structurados a Log Analytics
- [ ] Métricas tokens/costo Anthropic visibles
- [ ] Backup automático Postgres habilitado
- [ ] README setup local + producción
- [ ] CI passing
- [ ] CD a prod desde main
- [ ] LLM evals ≥80% pass

#### Datos

- [ ] 5 dashboards seeded
- [ ] `tag_validation_rules` con set default razonable
- [ ] Las 3 subs Azure cargan correctamente

#### Métricas de éxito (post-launch, 30 días)

- Adopción personal: ≥3 sesiones/sem (en lugar de Azure Cost Management).
- Chat IA: ≥70% turnos con tool calls (vs Q&A pasivo).
- Tag Quality: identificar ≥5 clusters de consistencia accionables en mes 1.
- p95 latency tablero prefab: <2s; p95 chat simple: <5s.
- Costo total mes 1: dentro de $80-160 USD.

---

## 10. Riesgos y mitigaciones

| Riesgo                                              | Mitigación                                                                                       |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Latencia alta en Tag Quality con cardinality grande | Pre-clustering algorítmico filtra antes del LLM; cap de 50 valores al LLM; pre-computed nightly  |
| Costo LLM sale de control                           | Prompt caching del schema; tracking de tokens en App Insights; alerta si >$50 USD/día            |
| SP del frontend comprometido                        | Vault separado (`kv-finaiops`); permiso scoped al secret de Fabric; rotación inmediata vía Bicep |
| Connection pool a Fabric se agota                   | Pool size 10 con queue; timeouts; circuit breaker; logs de connection events                     |
| Modelo IA genera SQL inválido                       | Parser whitelist + retry loop máx 3; logs de errores; fallback a "no pude responder"             |
| Falsos positivos en Consistencia                    | Confidence threshold 80%; user nunca pierde control; decisiones rechazadas se persisten          |
| Migración futura a multi-tenant rompe schema        | `owner_id` en cada tabla desde día 1; Drizzle migrations atómicas; tests de schema               |

---

## 11. Próximos pasos

1. **Plan de implementación** (writing-plans skill): descomponer este spec en pasos concretos con orden, dependencias, y checkpoints de revisión.
2. **Brainstorming Fase 0.5** (sticky tags): cuando Fase 0 esté lanzada y validada, abrir spec separado para overlays/reglas/taxonomías/mappings.
3. **Brainstorming Fase 1** (multi-tenant): después de Fase 0.5.

---

## Apéndice A — Referencias al data layer

Las queries del frontend dependen de:

- `silver_focus_cost` — desnormalizada, ~95 columnas FOCUS.
- `daily_spend_fact` — día × sub × región × servicio × charge_category × moneda.
- `daily_anomaly_baseline` — con `is_anomaly` flag y `z_score`.
- `monthly_spend_fact` — mes × sub × servicio × service_category × charge_category × moneda × pricing_currency.
- `monthly_spend_by_tag` — mes × tag explotado (incluye bucket `_untagged_`).
- `monthly_commitment` — mes × commitment (RIs, Savings Plans).
- `monthly_marketplace` — mes × publisher.
- `monthly_invoice` — mes × billing account.
- `monthly_unit_cost` — mes × resource_type × sku.
- `monthly_savings_rate` — mes × servicio.

**Naming**: snake_case. Si el frontend prefiere PascalCase para mostrar al user final, conversión en cliente. Para queries que vengan de catálogos externos en formato FOCUS oficial, usar la vista `v_focus_cost`.

**Multi-subscription**: las 3 subs viven juntas en `silver_focus_cost` y gold tables. Distinguir por `sub_account_id` (FOCUS estándar) o `sub_account_name`.

**Tags**: en `silver_focus_cost.tags` como `MapType<string,string>`. Desde T-SQL no se consulta con `tags['key']` (eso es Spark SQL). Para gráficos por tag, usar `monthly_spend_by_tag` que ya tiene el explode.

**Moneda**: filtrar por `billing_currency` o convertir antes de cruzar.

**Lo que NO está en el data layer**: KPIs definidos, presupuestos/forecast, alertas, datos de negocio (revenue, headcount), recommendations, datos de otros clouds. Cualquiera de esos lo persiste el backend de FinAIOps en su propio Postgres, o se obtiene de conectores externos en fases posteriores.
