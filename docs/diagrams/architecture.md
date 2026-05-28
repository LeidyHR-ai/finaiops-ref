# Arquitectura — FinAiOps + FOCUS

**Última actualización:** 2026-05-28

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
    USER([👤 Cliente TI724<br/>browser])

    subgraph FINAIOPS [" "]
        direction TB
        WEB[<b>FinAiOps</b><br/>webapp comercial<br/><i>7 features:</i><br/>Overview · Spending · Trends<br/>Anomalies · Tag Quality<br/>Explorer · Chat AI]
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

    USER -->|HTTPS<br/>auth con Azure AD| WEB
    WEB <-->|consulta SQL<br/>via Fabric| FOCUS
    FOCUS <-->|exports diarios<br/>+ trigger on-demand| AZ
    WEB <-.->|Chat AI<br/>tool-use| AI

    style FINAIOPS fill:#e3f2fd,stroke:#1976d2,stroke-width:2px
    style PIPELINE fill:#fff3e0,stroke:#f57c00,stroke-width:2px
    style AZURE fill:#f3e5f5,stroke:#7b1fa2,stroke-width:2px
    style WEB fill:#bbdefb
    style FOCUS fill:#ffe0b2
    style AZ fill:#e1bee7
```

**Lectura**: el cliente abre el browser → FinAiOps consulta el lago de datos FOCUS → el lago se hidrata de las subscriptions Azure del cliente vía Cost Management exports. El chat AI consulta los mismos datos vía tool-use.

---

## Vista 2 — Detallada (referencia técnica)

```mermaid
flowchart TB
    %% =========== EXTERNALS ===========
    USER([👤 Cliente TI724<br/>browser])
    ANT([🤖 Anthropic API<br/>Claude])

    %% =========== AZURE DEL CLIENTE ===========
    subgraph CLIENTE_AZURE ["Azure del cliente TI724 — 7 subscriptions"]
        direction TB
        SUBS[<b>7 Subscriptions</b><br/>FinOps · 12K · CLIENTES-PROD<br/>TI724-PROD · TI724-PRUEBAS<br/>TI724-AI-PROD · TI724-AI-PRUEBAS]
        CM[<b>Azure Cost Management</b><br/>14 exports configurados:<br/>7 daily MTD + 7 monthly]
        BLOB[<b>Blob Storage</b><br/>focusdevlanding/focus-test/<br/>7 prefixes per-sub<br/>manifests + parquets]
    end

    %% =========== PIPELINE FOCUS ===========
    subgraph PIPELINE_FOCUS ["Pipeline FOCUS — repo ~/FOCUS"]
        direction TB
        ORCH[<b>dp_focus_export_trigger</b><br/>id 18c5c4be-...<br/>schedules:<br/>• 8877fa46 → 06:00 UTC<br/>• bf9a406a → 10:00 UTC]
        SP_TRIG[<b>SP sp_focus_export_trigger</b><br/>Cost Mgmt Contributor sobre 7 subs<br/>creds en kv-finaiops-prod]
        POSTHUB[<b>dp_post_hub</b><br/>id 687115d7-...<br/>schedule legacy 01:00 disabled<br/><i>solo se ejecuta vía Execute Pipeline</i>]
        NB[<b>Notebooks Spark</b><br/>00 trigger /run<br/>02 load_silver<br/>03 daily aggregates<br/>04 monthly aggregates<br/>05 export_archive]
    end

    %% =========== FABRIC WORKSPACE ===========
    subgraph FABRIC ["Fabric — workspace ws-finaiops-prod"]
        direction TB
        SILVER[("<b>silver_focus_cost</b><br/>FOCUS dialecto Azure CM<br/>104 cols · ~195k rows<br/>partitioned by ChargePeriodStart")]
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
        FEATURES[<b>7 features</b><br/>Overview · Spending · Trends<br/>Anomalies · Tag Quality · 5 sub<br/>Explorer · Chat AI]
        SERVICES[<b>server/services</b><br/>overview · spending · trends<br/>anomalies · explorer · tag-quality]
        POOL[<b>lib/fabric/pool.ts</b><br/>fabricQuery<br/><i>retry-on-ELOGIN<br/>tras AAD token expiry</i>]
        SP_READ[<b>SP sp_kpi_reader_test</b><br/>Viewer en workspace]
        AUTH[<b>NextAuth + allowlist</b><br/>re-validación por request]
        CHAT_TOOLS[<b>lib/anthropic/tools</b><br/>propose_chart<br/>run_focus_query]
        UTIL[<b>lib/util/</b><br/>sql-dates · sql-strings · format]
        SOURCE[<b>lib/data/source.ts</b><br/>isFakeMode<br/><i>guard: prod + fake = throw</i>]
    end

    %% =========== SOPORTE AZURE ===========
    subgraph SOPORTE ["Infra soporte — rg-finaiops-prod"]
        direction TB
        KV[<b>kv-finaiops-prod</b><br/>fabric-creds-test<br/>postgres-conn<br/>anthropic-api-key<br/>nextauth-secret<br/>azure-ad-client-secret]
        PG[<b>finaiops-pg</b><br/>NextAuth sessions<br/>audit_log<br/>allowed_emails]
        AAD[<b>Azure AD App<br/>FinAiOps Web</b><br/>appId 726ad9cb-...]
        ACR[<b>finaiopsacr</b><br/>Container Registry<br/>imagen web]
        APPINS[<b>finaiops-ai</b><br/>App Insights + LAW]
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
    USER -->|HTTPS| FEATURES
    FEATURES --> SERVICES
    SERVICES --> POOL
    SERVICES --> UTIL
    SERVICES --> SOURCE
    POOL -->|SQL queries<br/>via mssql + AAD| SQL_EP
    SP_READ -.->|auth| POOL
    FEATURES --> AUTH
    AUTH --> PG
    AUTH --> AAD
    FEATURES --> CHAT_TOOLS
    CHAT_TOOLS -->|HTTPS<br/>messages API + tool-use| ANT
    CHAT_TOOLS -->|run_focus_query| POOL

    %% =========== INFRA ===========
    KV -.secrets.-> FINAIOPS
    KV -.secrets.-> PIPELINE_FOCUS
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

### Servicios principales (SQL endpoint → service → page)

| Page        | Server service                           | Tablas Fabric consumidas                                       |
| ----------- | ---------------------------------------- | -------------------------------------------------------------- |
| Overview    | `services/overview.ts`                   | `monthly_spend_fact`, `daily_spend_fact`                       |
| Spending    | `services/spending.ts`                   | `monthly_spend_fact`, `monthly_spend_by_tag`                   |
| Trends      | `services/trends.ts`                     | `daily_spend_fact`, `dim_sub_account`                          |
| Anomalies   | `services/anomalies.ts`                  | `daily_anomaly_baseline`                                       |
| Tag Quality | `services/tag-quality.ts`                | `silver_focus_cost` (Tags_json), `monthly_spend_by_tag`        |
| Explorer    | `services/explorer.ts`                   | `silver_focus_cost`, `monthly_spend_by_tag`, `dim_sub_account` |
| Chat AI     | `lib/anthropic/tools/run-focus-query.ts` | Cualquiera (via tool-use con guardrails)                       |

### Service Principals (2 distintos)

| SP                        | Rol                                      | Usado por                     | Secret expira |
| ------------------------- | ---------------------------------------- | ----------------------------- | ------------- |
| `sp_kpi_reader_test`      | Viewer en `ws-finaiops-prod`             | `fabricQuery` para SQL reads  | —             |
| `sp_focus_export_trigger` | Cost Management Contributor sobre 7 subs | Orchestrator para POST `/run` | 2028-05-20    |

---

## Multi-tenant futuro (Fase 1)

Hoy el diagrama es single-tenant (TI724). Para Fase 1 cada componente tiene un punto de extensión:

- **Currency**: `lib/filters/global.ts` ya cableado end-to-end con `cur` (USD default). Ver comentario header del archivo.
- **Tag canónico por tenant**: `lib/config/tags.ts` con `DEFAULT_TAG_KEY_CANONICAL` env-overridable.
- **Subscriptions**: hoy hardcoded en notebook `00_trigger_exports.py`. Multi-tenant requiere onboarding script o pipeline parameter.
- **Service Principals**: hoy 1 set por workload. Multi-tenant requiere SP per-tenant o un SP central con role assignments dinámicos.
- **Workspaces Fabric**: hoy 1 workspace. Multi-tenant podría ser 1 workspace per tenant o filtros por sub en el workspace compartido.

---

## Para actualizar este diagrama

1. Editar el bloque ` ```mermaid `.
2. Probar el render en <https://mermaid.live>.
3. Si agregás un componente nuevo, actualizar también la sección "Lectura" correspondiente.
4. Commit en el mismo PR que el cambio funcional.
