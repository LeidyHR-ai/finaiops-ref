# Arquitectura — FinAiOps + FOCUS

**Última actualización:** 2026-06-05

Documento vivo. Si cambia un componente, schedule, secret o flujo, actualizar acá en el mismo commit que el cambio.

**URLs de producción:**

- **Canonical (Azure):** https://finaiops-web.agreeablemoss-dd0b8e8c.eastus2.azurecontainerapps.io
- **Alias corporativo:** https://finance.ti724.com (cara comercial — ambas funcionan)

---

## Cómo ver / exportar

- **GitHub**: este archivo renderiza Mermaid automáticamente al abrirlo.
- **PNG / SVG**: copiar el bloque ` ```mermaid ` y pegarlo en <https://mermaid.live> — desde ahí exportás a PNG, SVG, o draw.io XML.
- **VS Code**: extensión "Markdown Preview Mermaid Support" muestra el render en vivo.

---

## Vista 1 — Alto nivel (presentación a cliente / contexto en 30 segundos)

```mermaid
flowchart LR
    %% Layout horizontal: cliente → producto → datos
    USER([👤 Cliente TI724<br/>finance.ti724.com])

    subgraph FINAIOPS [" "]
        direction TB
        WEB[<b>FinAiOps</b><br/>webapp comercial<br/><i>7 features:</i><br/>Resumen · Gasto · Tendencias<br/>Anomalías · Analítica de Tags<br/>Explorador · Chat IA]
    end

    subgraph PIPELINE [" "]
        direction TB
        FOCUS[<b>Pipeline de datos FOCUS</b><br/>orquesta exports Azure CM<br/>y los transforma a un modelo<br/>FOCUS estándar<br/><i>2 cargas diarias: 06 y 10 UTC</i>]
    end

    subgraph AZURE [" "]
        direction TB
        AZ[<b>Azure del cliente</b><br/>7 subscriptions<br/><i>FinOps · 12K · CLIENTES-PROD<br/>TI724-PROD · TI724-PRUEBAS<br/>TI724-AI-PROD · TI724-AI-PRUEBAS</i>]
    end

    AI([🤖 Anthropic<br/>Claude API])

    USER -->|HTTPS<br/>auth con Entra ID| WEB
    WEB <-->|consulta SQL<br/>via Fabric| FOCUS
    FOCUS <-->|14 exports<br/>7 daily MTD + 7 monthly| AZ
    WEB <-.->|Chat IA<br/>tool-use| AI

    style FINAIOPS fill:#e3f2fd,stroke:#1976d2,stroke-width:2px
    style PIPELINE fill:#fff3e0,stroke:#f57c00,stroke-width:2px
    style AZURE fill:#f3e5f5,stroke:#7b1fa2,stroke-width:2px
    style WEB fill:#bbdefb
    style FOCUS fill:#ffe0b2
    style AZ fill:#e1bee7
```

**Lectura**: el cliente abre el browser → FinAiOps consulta el lago de datos FOCUS → el lago se hidrata de las subscriptions Azure del cliente vía Cost Management exports. El chat IA consulta los mismos datos vía tool-use.

---

## Vista 2 — Detallada (referencia técnica)

```mermaid
flowchart TB
    %% =========== EXTERNALS ===========
    USER([👤 Cliente TI724<br/>finance.ti724.com<br/>canonical agreeablemoss-...])
    ANT([🤖 Anthropic API<br/>Claude tool-use])

    %% =========== AZURE DEL CLIENTE ===========
    subgraph CLIENTE_AZURE ["Azure del cliente TI724 — 7 subscriptions"]
        direction TB
        SUBS[<b>7 Subscriptions</b><br/>FinOps · 12K · CLIENTES-PROD<br/>TI724-PROD · TI724-PRUEBAS<br/>TI724-AI-PROD · TI724-AI-PRUEBAS]
        CM[<b>Azure Cost Management</b><br/>14 exports REQUERIDOS:<br/>7 daily MTD + 7 monthly TheLastMonth<br/><i>sin monthly, silver pierde fin de mes</i>]
        BLOB[<b>Blob Storage</b><br/>focusdevlanding/focus-test/<br/>7 prefixes per-sub<br/>manifests + parquets]
    end

    %% =========== PIPELINE FOCUS ===========
    subgraph PIPELINE_FOCUS ["Pipeline FOCUS — repo ~/FOCUS"]
        direction TB
        ORCH[<b>dp_focus_export_trigger</b><br/>id 18c5c4be-...<br/>schedules:<br/>• 8877fa46 → 06:00 UTC<br/>• bf9a406a → 10:00 UTC]
        SP_TRIG[<b>SP sp_focus_export_trigger</b><br/>Cost Mgmt Contributor sobre 7 subs<br/>creds en kv-finaiops-prod<br/>expira 2028-05-20]
        POSTHUB[<b>dp_post_hub</b><br/>id 687115d7-...<br/>schedule legacy 01:00 disabled<br/><i>solo via Execute Pipeline</i>]
        NB[<b>Notebooks Spark</b><br/>00 trigger /run<br/>02 load_silver<br/>03 daily aggregates<br/>04 monthly aggregates<br/>05 export_archive]
    end

    %% =========== FABRIC WORKSPACE ===========
    subgraph FABRIC ["Fabric — workspace ws-finaiops-prod"]
        direction TB
        SILVER[("<b>silver_focus_cost</b><br/>FOCUS dialecto Azure CM<br/>104 cols · ~205k rows<br/>partitioned by ChargePeriodStart<br/><i>incluye Tags_json NVARCHAR(MAX)</i>")]
        subgraph GOLD_TABLES ["Tablas gold"]
            direction LR
            G1[(monthly_spend_fact)]
            G2[(daily_spend_fact)]
            G3[(monthly_spend_by_tag)]
            G4[(daily_spend_by_tag)]
            G5[(daily_anomaly_baseline)]
            G6[(dim_sub_account)]
            G7[(monthly_unit_cost)]
        end
        SQL_EP[<b>SQL Endpoint</b><br/>p3ujib3glrcuvkb5nr3vvcjxqu...<br/>datawarehouse.fabric.microsoft.com]
    end

    %% =========== APP FINAIOPS ===========
    subgraph FINAIOPS ["FinAiOps — repo ~/FinAiOps · Container App finaiops-web"]
        direction TB
        FEATURES[<b>7 features</b> · idioma A2 ES+EN técnico<br/>Resumen · Gasto · Tendencias<br/>Anomalías · Analítica de Tags · 3 sub<br/>Resumen · Cobertura · Contrato<br/>Explorador · Chat IA]
        CHARTS[<b>Charts component</b><br/>area / bar / line / stacked-bar<br/>ToggleableLegend · preserveStartEnd<br/>paleta brand TI724 vía CSS vars]
        OVERVIEW_C[<b>OverviewControls</b><br/>stack picker 5 dims<br/>DataFreshnessBadge]
        SERVICES[<b>server/services</b><br/>overview · spending · trends<br/>anomalies events · explorer<br/>tag-quality-metrics<br/>tag-contract · tag-quality-evolution]
        POOL[<b>lib/fabric/pool.ts</b><br/>fabricQuery<br/><i>retry-on-transient:</i><br/>ELOGIN · aborted · ETIMEOUT<br/>ECONNRESET · ECONNCLOSED · EPIPE]
        SP_READ[<b>SP sp_kpi_reader_test</b><br/>Viewer en workspace]
        AUTH[<b>Auth.js v5</b><br/>microsoft-entra-id callback<br/>AUTH_URL + AUTH_TRUST_HOST<br/>allowlist re-validation por request]
        CHAT_TOOLS[<b>lib/anthropic/tools</b><br/>propose_chart<br/>run_focus_query]
        UTIL[<b>lib/util/</b><br/>sql-dates · sql-strings · format<br/>tag-aggregation<br/>tenant-tz aware America/Bogota]
        TAG_SAFE[<b>lib/tag-quality/</b><br/>tag-key-safe · resolve-selected-key<br/>guard único contra SQL injection]
        SOURCE[<b>lib/data/source.ts</b><br/>isFakeMode<br/><i>HARD GUARD: prod + fake = throw</i>]
        FILTERS[<b>lib/filters/parse.ts</b><br/>currentMonthRange con fallback<br/><i>día 1: from > to → mes anterior hasta D-2</i>]
    end

    %% =========== SOPORTE AZURE ===========
    subgraph SOPORTE ["Infra soporte — rg-finaiops-prod"]
        direction TB
        KV[<b>kv-finaiops-prod</b><br/>fabric-creds-test<br/>postgres-conn<br/>anthropic-api-key<br/>auth-secret<br/>azure-ad-client-secret]
        PG[<b>finaiops-pg</b><br/>NextAuth sessions · allowed_emails<br/>tag_contracts · contract_keys<br/>canonical_values · sub_overrides<br/>audit_log]
        AAD[<b>Entra ID App</b><br/>FinAiOps Web<br/>appId 726ad9cb-...<br/>redirect URIs: canonical + alias]
        DNS[<b>DNS zone ti724.com</b><br/>sub CLIENTES-PRODUCCION<br/>CNAME finance + TXT asuid<br/>managed cert auto-renew]
        ACR[<b>finaiopsacr</b><br/>Container Registry<br/>imagen web]
        APPINS[<b>finaiops-ai</b><br/>App Insights + LAW]
        CONTRACTS_BLOB[<b>contracts blob storage</b><br/>Markdown rendered<br/>via managed identity]
    end

    %% =========== FLUJOS DE DATOS ===========
    SUBS -->|recursos<br/>consumen $$| CM
    CM -->|exports<br/>2-3 min post-trigger| BLOB
    SP_TRIG -.->|auth| ORCH
    ORCH -->|POST /run| CM
    ORCH -->|Wait 45min<br/>+ Execute Pipeline| POSTHUB
    BLOB -->|lectura<br/>shortcut Lakehouse| NB
    POSTHUB --> NB
    NB -->|overwrite +<br/>dedup monthly>daily| SILVER
    NB -->|aggregate| GOLD_TABLES
    SILVER -.dentro de.-> FABRIC
    GOLD_TABLES -.dentro de.-> FABRIC
    SQL_EP -.expone.-> SILVER
    SQL_EP -.expone.-> GOLD_TABLES

    %% =========== FLUJOS DE APP ===========
    USER -->|HTTPS<br/>alias o canonical| FEATURES
    FEATURES --> OVERVIEW_C
    FEATURES --> CHARTS
    FEATURES --> SERVICES
    SERVICES --> POOL
    SERVICES --> FILTERS
    SERVICES --> UTIL
    SERVICES --> TAG_SAFE
    SERVICES --> SOURCE
    POOL -->|SQL queries<br/>via mssql + Entra ID| SQL_EP
    SP_READ -.->|auth| POOL
    FEATURES --> AUTH
    AUTH --> PG
    AUTH --> AAD
    SERVICES --> PG
    SERVICES -->|wizard de contrato<br/>persiste + uploadContractMd| CONTRACTS_BLOB
    FEATURES --> CHAT_TOOLS
    CHAT_TOOLS -->|HTTPS<br/>messages API + tool-use| ANT
    CHAT_TOOLS -->|run_focus_query| POOL

    %% =========== INFRA ===========
    KV -.secrets.-> FINAIOPS
    KV -.secrets.-> PIPELINE_FOCUS
    DNS -.alias resuelve a.-> FINAIOPS
    ACR -.deploy.-> FINAIOPS
    FINAIOPS -.logs + traces.-> APPINS

    %% =========== ESTILOS ===========
    style CLIENTE_AZURE fill:#f3e5f5,stroke:#7b1fa2,stroke-width:2px
    style PIPELINE_FOCUS fill:#fff3e0,stroke:#f57c00,stroke-width:2px
    style FABRIC fill:#fce4ec,stroke:#c2185b,stroke-width:2px
    style FINAIOPS fill:#e3f2fd,stroke:#1976d2,stroke-width:2px
    style SOPORTE fill:#f1f8e9,stroke:#558b2f,stroke-width:1px
    style GOLD_TABLES fill:#fff9c4,stroke:#fbc02d,stroke-width:1px
```

---

## Lectura de la vista detallada

### Cadena temporal típica (1 día)

| Hora UTC | Evento                                            | Resultado                                                               |
| -------- | ------------------------------------------------- | ----------------------------------------------------------------------- |
| 06:00    | Schedule `8877fa46` dispara orchestrator          | POST `/run` a los 7 daily MTD exports                                   |
| 06:03    | Azure CM produce parquets en blob                 | Manifests escritos en `focusdevlanding/focus-test/`                     |
| 06:45    | Orchestrator ejecuta `dp_post_hub` (Wait 45min)   | Notebooks Spark corren, silver + gold se reescriben                     |
| ~07:00   | Silver con D-1 al ~84% disponible                 | Usuario madrugador Colombia (~02:00 hora local) ve data fresca parcial  |
| 10:00    | Schedule `bf9a406a` dispara orchestrator de nuevo | Segundo ciclo                                                           |
| ~10:45   | Silver con D-1 al ~95% disponible                 | Cliente cumple compromiso "D-1 al ~95% a las 6 AM Colombia (11:00 UTC)" |

### Por qué hay 2 schedules (decisión 2026-05-22)

Azure Cost Management produce data D-1 **progresivamente durante 12h post-cierre**. Un solo trigger a las 04:00 UTC capturaba ~76%. Dos triggers (06:00 + 10:00) garantizan ~95% al momento que el cliente abre el sitio.

### Por qué 14 exports y no 7 (decisión 2026-06-02)

Por cada sub se requieren **2 exports** en Azure CM:

1. **Daily MTD** — rolling para el mes en curso, se resetea al cambiar de mes.
2. **Monthly TheLastMonth** — fuente autoritativa para meses cerrados, publicado ~día 5 del mes siguiente.

**Sin monthly, silver pierde data del fin de mes** cuando el Daily MTD se reset al mes nuevo. Lección del incidente 2026-06-02 (3 monthly exports faltantes → 30-may con solo 2 de 7 subs visible). Ver `~/FOCUS/docs/operations/2026-06-02-monthly-exports-missing.md`.

### Servicios principales (page → service → tablas Fabric)

| Page                                      | Server service                                        | Tablas Fabric consumidas                                          |
| ----------------------------------------- | ----------------------------------------------------- | ----------------------------------------------------------------- |
| Resumen (`/overview`)                     | `overview.ts` + `trends.ts` (daily stack)             | `monthly_spend_fact`, `daily_spend_fact`                          |
| Gasto (`/spending`)                       | `spending.ts`                                         | `monthly_spend_fact`, `monthly_spend_by_tag`                      |
| Tendencias (`/trends`)                    | `trends.ts` con 5 stack dims                          | `daily_spend_fact`, `dim_sub_account`                             |
| Anomalías (`/anomalies`)                  | `anomalies.ts` con `listAnomalyEvents`                | `daily_anomaly_baseline`                                          |
| Analítica de Tags `/tag-quality/overview` | `tag-quality-metrics.ts`                              | `silver_focus_cost` (Tags_json), `monthly_spend_by_tag`           |
| · `/tag-quality/coverage`                 | `tag-quality-metrics.ts` + `tag-quality-evolution.ts` | `silver_focus_cost`, `monthly_spend_by_tag` (con vista Evolution) |
| · `/tag-quality/contract`                 | `tag-contract.ts`                                     | Postgres (tag_contracts + relacionadas) + blob (Markdown render)  |
| Explorador (`/explorer`)                  | `explorer.ts`                                         | `silver_focus_cost`, `monthly_spend_by_tag`, `dim_sub_account`    |
| Chat IA                                   | `lib/anthropic/tools/run-focus-query.ts`              | Cualquiera (via tool-use con guardrails)                          |

### Service Principals (2 distintos)

| SP                        | Rol                                      | Usado por                     | Secret expira |
| ------------------------- | ---------------------------------------- | ----------------------------- | ------------- |
| `sp_kpi_reader_test`      | Viewer en `ws-finaiops-prod`             | `fabricQuery` para SQL reads  | —             |
| `sp_focus_export_trigger` | Cost Management Contributor sobre 7 subs | Orchestrator para POST `/run` | 2028-05-20    |

### Lecciones técnicas embebidas (operación)

| Concepto                           | Dónde vive                                                 | Por qué importa                                                               |
| ---------------------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `fabricQuery` retry-on-transient   | `lib/fabric/pool.ts`                                       | Recovery automático ante ELOGIN/aborted/ETIMEOUT/ECONNRESET/ECONNCLOSED/EPIPE |
| `currentMonthRange` fallback día 1 | `lib/filters/parse.ts`                                     | Si `from > to` el día 1 del mes → cae al mes anterior recortado hasta D-2     |
| Hard guard fake-data en prod       | `lib/data/source.ts`                                       | `NODE_ENV=production + USE_FAKE_DATA=true` → throw inmediato                  |
| Tenant TZ aware                    | `lib/util/sql-dates.ts`                                    | "Hoy/ayer/N días" se calculan en America/Bogota, no UTC                       |
| T-SQL booleanos                    | `lib/fabric/queries/tag-coverage.ts` + memoria persistente | Usar `1 = 1`, NO `TRUE` (Fabric SQL rechaza con error 4145)                   |
| Tag key safe                       | `lib/tag-quality/tag-key-safe.ts`                          | Guard único contra SQL injection en interpolación de keys                     |
| Idioma A2                          | toda la UI                                                 | Español genérico + términos técnicos FOCUS/Azure en inglés (NO i18n setup)    |

---

## Multi-tenant futuro (Fase 1)

Hoy el diagrama es single-tenant (TI724). Para Fase 1 cada componente tiene un punto de extensión:

- **Currency**: `lib/filters/global.ts` ya cableado end-to-end con `cur` (USD default). Ver comentario header del archivo.
- **Tag canónico por tenant**: `lib/config/tags.ts` con `DEFAULT_TAG_KEY_CANONICAL` env-overridable. Hoy: `Application_Service`.
- **Timezone por tenant**: `lib/util/sql-dates.ts` con `DEFAULT_TENANT_TIMEZONE = 'America/Bogota'`. Multi-tenant requiere parametrizar por tenant.
- **Subscriptions**: hoy hardcoded en notebook `00_trigger_exports.py`. Multi-tenant requiere onboarding script o pipeline parameter.
- **Service Principals**: hoy 1 set por workload. Multi-tenant requiere SP per-tenant o un SP central con role assignments dinámicos.
- **Workspaces Fabric**: hoy 1 workspace. **Estrategia decidida 2026-06-06: híbrida secuenciada por tamaño de cliente.** Modelo B (workspace+deploy per cliente — cada uno con su Fabric workspace, Postgres, Container App, KV) activo desde hoy para clientes grandes. Modelo A (workspace compartido + filtrado per-tenant via `WHERE tenant_id` o vistas per-tenant) se retoma en 2026-10-06 (~4 meses) para evaluar onboarding de clientes pequeños bajo costo de operación compartida. La fundación de Modelo A (columna `tenant_id` en users/allowed_users, tenant resolution desde sesión, contract schema tenant-aware) cerrada por PR #16 + migración 0007 (aplicada 2026-06-06) queda en place para la retomada de octubre.
- **Tag contract**: schema Postgres ya tenant-aware (campo `tenant_id`), pero el resolver actual usa `resolveTenantId()` hardcoded — listo para flipear cuando aparezca el segundo tenant.
- **i18n real (bilingüe)**: hoy hardcoded español + términos técnicos EN (approach A2). Cuando aparezca un cliente inglés-hablante: instalar `next-intl`, mover strings a `messages/{es,en}.json`, locale switcher.
- **Onboarding checklist Azure CM**: para cada sub nueva, configurar AMBOS exports (Daily MTD + Monthly). Sin monthly, el cierre de mes pierde data — ver lección 2026-06-02.

---

## Para actualizar este diagrama

1. Editar el bloque ` ```mermaid `.
2. Probar el render en <https://mermaid.live>.
3. Si agregás un componente nuevo, actualizar también la sección "Lectura" correspondiente.
4. Commit en el mismo PR que el cambio funcional.
