# FinAiOps — Catálogo de KPIs y Fórmulas FOCUS

**Versión:** 1.0 · **Última actualización:** 2026-05-16 · **Cumple:** FOCUS Spec 1.0r2

Catálogo de las métricas, fórmulas y casos de uso que FinAiOps computa sobre datos FOCUS. Este documento es el contrato técnico entre el motor de queries y cualquier consumidor: UI del producto, chat AI conversacional, sales engineering, security review, customer-facing API specs.

---

## En una página

FinAiOps consume datos FOCUS-conformes (`silver_focus_cost` en Microsoft Fabric Lakehouse) y los transforma en 32 KPIs estructurados por **tier de madurez FinOps**:

- **Tier 1 — Unit cost (la salsa):** costo por unidad técnica (core-hora, GB-RAM-hora, GB-storage-mes) o de negocio (aplicación, cliente, pedido, query).
- **Tier 2 — Sliced aggregate:** costo agrupado por dimensión FOCUS (SKU, servicio, región, tag).
- **Tier 3 — Total aggregate:** métricas globales (ESR, burn rate, MoM variance).

Los tiers coexisten — el cliente opera en cualquier nivel y baja especificidad cuando lo necesita. Principio del producto: **add specificity, don't break what works**.

---

## Inventario

### Archivos del catálogo

| Archivo                     | Contenido                                                                                   | Forma             |
| --------------------------- | ------------------------------------------------------------------------------------------- | ----------------- |
| `kpis.json`                 | 32 KPIs (definición, capability FinOps, persona, tier, fórmula asociada, dependencias)      | JSON estructurado |
| `formulas.json`             | 20 fórmulas (14 oficiales FOCUS curso + 6 derivadas FinAiOps), pseudo-SQL, edge cases, tier | JSON estructurado |
| `use-cases.json`            | 64 casos de uso de negocio (pregunta, persona, KPIs asociados, flag unit economics)         | JSON estructurado |
| `sku_reference.json`        | 1.090 SKUs de Azure VM con specs (vCPU, GB-RAM, GB-storage local, GPU)                      | JSON estructurado |
| `sku_reference.schema.md`   | Contrato del SKU reference table (campos, origen, mantenimiento)                            | Markdown          |
| `sku_reference_orphans.sql` | Detector de SKUs nuevos no mapeados (alerta operativa)                                      | SQL               |

### Resumen de KPIs (32 total)

| Tier                     | Cantidad | Estado                                                                             |
| ------------------------ | -------- | ---------------------------------------------------------------------------------- |
| **1 — Unit cost**        | 11       | 4 viables hoy + 7 viable_con_dependencia (SKU reference / tag JOIN / data externa) |
| **2 — Sliced aggregate** | 4        | Todos viables hoy                                                                  |
| **3 — Total aggregate**  | 17       | 5 viables + 12 out_mvp (Sustainability, Education, Migration)                      |

### Resumen de fórmulas (20 total)

| Categoría                       | Cantidad | Origen                                                                                          |
| ------------------------------- | -------- | ----------------------------------------------------------------------------------------------- |
| Oficiales FOCUS (curso oficial) | 14       | `focusv 2.docx` curado, bilingüe ES/EN                                                          |
| Derivadas FinAiOps              | 6        | Validadas Ronda 2-3 mesa redonda (compute unit cost, storage unit cost, application allocation) |

---

## Ladder unit-cost compute (diferenciador del producto)

```
Tier 3 (total aggregate)   →  ESR global, total burn, MoM variance                  [table stakes]
       ↓
Tier 2 (sliced by SKU)     →  Cost per VM-Hour by SKU                               [baseline, materializado en monthly_unit_cost]
       ↓
Tier 1 (granular técnico)  →  Cost per Core-Hour          (requires SKU reference)
                              Cost per GB-RAM-Hour        (requires SKU reference)
                              Cost per GB-Storage-Month   (no requires SKU reference)
Tier 1 (granular business) →  Cost per Application        (requires tag JOIN; daily=35-day window, monthly=full history)
                              Cost per Customer/Order/Query   (out-of-FOCUS, requires customer business data feed)
```

Los tiers se **layeran**, no se reemplazan. Un consumidor del producto puede ver simultáneamente "ESR global -25%" (Tier 3), "Cost per VM-Hour del D4s_v3: $0.18" (Tier 2), y "Cost per Core-Hour del cluster CRM: $0.045" (Tier 1).

---

## Dependencias externas (declaradas para customer / security review)

El catálogo computa contra datos FOCUS, pero **no todas las métricas se cierran solo con FOCUS**. Las dependencias externas están declaradas en cada entry y se resumen acá:

### 1. SKU reference table (`sku_reference.json`)

**Requerida por:** Cost per Core-Hour, Cost per GB-RAM-Hour (Tier 1 técnico compute).

- **Origen:** Azure ARM API `Microsoft.Compute/skus`
- **Volumen actual:** 1.090 SKUs activos (snapshot 2026-05-16, región `eastus`)
- **Cobertura:** 144 familias Azure, rango 1 → 832 cores, 0.5 → 15.200 GB-RAM, 36 SKUs con GPU
- **Mantenimiento:** refresh mensual via `agents/scripts/fetch-sku-reference.mjs` + detector de huérfanos semanal (`sku_reference_orphans.sql`)
- **Política de SKU no mapeado:** NULL (no error, no estimación). Loggear para mantenimiento.
- **Multi-cloud futuro:** schema diseñado con `cloud_provider` key — extensible a AWS instance types y GCP machine types.

### 2. Business denominators (data del cliente)

**Requerida por:** Cost per Customer, Cost per Order, Cost per Query, Cost per Inference, y cualquier "Cost per <business unit>" no derivable de tags.

- **Origen:** sistemas internos del cliente (telemetría de producto, base transaccional, CRM, sistema contable).
- **NO está en FOCUS.** El catálogo declara `requires_business_denominator: true` en las fórmulas que lo necesitan.
- **Acción del cliente:** conectar feed propio con identificadores conciliables con tags FOCUS (típicamente `Application`, `CostCenter`, `Environment`).

### 3. Daily tag data (`daily_spend_by_tag`)

**Requerida por:** Cost per Application con granularidad diaria.

- **Estado:** **DEPLOYED EN PRODUCCIÓN 2026-05-16** — tabla `daily_spend_by_tag` (Managed delta) en lakehouse `lh_focus_data`, workspace `ws-finaiops-prod`. Pipeline `dp_post_hub` corre daily 06:00 UTC con duración ~13 min.
- **Window oficial:** últimos 35 días (alineado con tabla existente `daily_spend_fact`). Histórico >35 días → fallback a `monthly_spend_by_tag` (full history).
- **Tag key canónico:** `'Application'` (verificado en uso real de FinAiOps).
- **Schema asymmetry:** columna fecha en `daily_spend_by_tag` es `charge_period_start` (DATE, día); en `monthly_spend_by_tag` es `billing_month` (DATE, primer día del mes). Resto del schema idéntico.
- **Validación post-deploy:** 3 queries en `daily_spend_by_tag_validation.sql` (cardinalidad, sanity tagged/untagged, sample Cost per Application).

---

## Limitaciones declaradas (importante para contratos / SLAs)

### Granularidad temporal por métrica

| Métrica                                              | Granularidad disponible                                                                                                |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Cost compositions (List/Contracted/Effective/Billed) | Charge-level (sub-diario), agregable a cualquier ventana                                                               |
| Cost per VM-Hour by SKU                              | Mensual (vía `monthly_unit_cost`, full history)                                                                        |
| Cost per Core-Hour / GB-RAM-Hour                     | Mensual (silver + SKU reference; query-time agregación si se necesita más fino)                                        |
| Cost per GB-Storage-Month                            | Mensual (vía silver)                                                                                                   |
| Cost per Application                                 | Mensual: full history (`monthly_spend_by_tag`) · Diario: **35-day window** (`daily_spend_by_tag`, deployed 2026-05-16) |
| Usage MoM Delta                                      | Mensual                                                                                                                |
| Savings (vs List / Rate Optimization / Commitment)   | Mensual o más fino según query                                                                                         |

### Bloqueos por gap de data

- **FOCUS-12 Amortization (detalle de RIs/SPs):** bloqueado por gap en silver — faltan columnas `CommitmentDiscountQuantity` y `CommitmentDiscountUnit`. Workaround operativo: usar `EffectiveCost` (ya amortizado por el CSP). Escalación documentada en `agents/roundtable/02-formula-curator.md`.
- **FOCUS-14 Invoice reconciliation:** bloqueado por dependencia externa — feed de invoices del proveedor no ingerido. Sin proxy viable hoy.

### Out-of-scope (MVP actual)

- **11 KPIs OUT MVP:**
  - 8 KPIs de Cloud Sustainability (Carbon emissions, Carbon efficiency, Carbon per spend, etc.)
  - 2 KPIs de FinOps Education & Enablement
  - 1 KPI de Total Migration Cost Savings
  - 1 KPI de Carbon-tagging policy compliance

  Razón: decisión de scope del MVP (no gap técnico).

- **28 use cases FOCUS v1.1/1.2/1.3:** requieren columnas post-1.0r2 (Marketplace*, CapacityReservation*, ChargeSubcategory, PricingCurrency, etc.). Bloqueados en `FORBIDDEN_COLUMNS` del Explorer hasta upgrade FOCUS 1.2.
- **FOCUS-08 What-if scenarios:** no es métrica de Reporting — herramienta de Planning, requiere input del usuario. Implementable como endpoint separado, no en el catálogo de KPIs.

---

## Cumplimiento y versiones

| Spec                            | Versión soportada hoy                                                                           | Roadmap                                                                                         |
| ------------------------------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| **FOCUS**                       | 1.0r2 estricto (44/45 cols + 8 cols post-1.0r2 reservadas en silver pero FORBIDDEN en producto) | Upgrade a 1.2 (sesión futura, desbloquea Marketplace, Capacity Reservations, ChargeSubcategory) |
| **FinOps Foundation Framework** | 6 personas + 21 capabilities (taxonomía oficial)                                                | —                                                                                               |
| **Cloud providers soportados**  | Azure (`eastus2`)                                                                               | AWS, GCP cuando llegue multi-cloud                                                              |
| **Tenancy**                     | Single-tenant TI724                                                                             | Multi-tenant en Fase 1+ del roadmap                                                             |
| **Multi-currency**              | Sí — siempre filtrar/agrupar por `BillingCurrency` antes de sumar                               | —                                                                                               |

---

## Trazabilidad

Cada entry del catálogo apunta a su fuente:

- **Fórmulas oficiales (FOCUS-01..14):** extraídas del curso oficial FOCUS (`focusv 2.docx`, bilingüe ES/EN). Snapshot en `agents/spec/formulas_focus_curadas.json`.
- **Fórmulas derivadas (FOCUS-DERIVED-01..06):** propuestas validadas en el proceso de mesa redonda multi-agente (`agents/roundtable/02-formula-curator.md`), refinadas según la tesis unit-cost del proyecto.
- **KPIs y use cases:** extraídos de `agents/spec/KPI.xlsx` y `agents/spec/Usecases.xlsx`. Conversiones en `agents/master/`.
- **Índice oficial de columnas FOCUS:** `agents/spec/focus-columns.md` (snapshot 2026-05-16 de https://focus.finops.org/focus-columns/).
- **Análisis intermedios (auditoría del proceso de curación):** `agents/roundtable/01-*.md`, `02-*.md`.

---

## Mantenimiento

| Artefacto                                        | Cadencia                                               | Owner                                   |
| ------------------------------------------------ | ------------------------------------------------------ | --------------------------------------- |
| `kpis.json` / `formulas.json` / `use-cases.json` | On-demand (nuevas FOCUS releases, decisiones de scope) | FinAiOps curation team                  |
| `sku_reference.json`                             | Mensual + on-demand cuando orphan check dispara        | Data engineer / automatización pipeline |
| `sku_reference_orphans.sql`                      | Semanal (job programado recomendado)                   | Pipeline ops                            |
| `daily_spend_by_tag` (deployed)                  | Daily refresh 06:00 UTC, 35-day rolling window         | Pipeline `~/FOCUS/`                     |
| FOCUS spec snapshot                              | Cuando FinOps Foundation publique nueva release        | FinAiOps curation team                  |

---

## Consumidores del catálogo

La biblioteca está diseñada para ser invocada por:

- **Producto FinAiOps:** chat AI conversacional, Explorer self-service, dashboards prefab (Overview, Spending, Trends, Anomalies, Tag Quality)
- **Sales engineering:** specs de "qué mide FinAiOps" para demos, RFPs, propuestas comerciales
- **Security review:** declaración de fuentes de data, dependencias externas, limitaciones, residencia
- **Customer-facing API specs:** cuando se publique API externa al cliente final
- **Dev futuro:** implementación de features sin re-investigar el catálogo FOCUS desde cero

### Patrón de invocación

```js
// Pseudo-código
const formula = formulas.find((f) => f.id === 'FOCUS-DERIVED-02');
// → expression, required_focus_cols, required_joins, filters_recommended, edge_cases
// Renderizar SQL contra silver_focus_cost + sku_reference
// Aplicar filtros recomendados y manejar edge_cases (NULLIF, COALESCE, ServiceCategory filter)
```

---

## Glosario

- **Tier 1 / 2 / 3:** clasificación de madurez de unit cost (ver Ladder arriba).
- **Unit cost:** costo por unidad. Técnica (core, GB-RAM, GB-storage) o de negocio (cliente, pedido, query, aplicación).
- **Effective Cost:** costo amortizado con descuentos y commitments aplicados. **Default del producto** para chargeback honesto y TCO real.
- **Billed Cost:** costo literal en la factura del período. Disponible como toggle UI para reconciliación contable estricta.
- **Tier 1 técnico vs business:** core/GB son técnicos (vienen del CSP + SKU reference). Customer/Order son business (requieren data del cliente).
- **Status de entry:**
  - `viable` — computable hoy con data presente
  - `viable_con_dependencia` — computable con setup adicional (SKU reference build, tag JOIN, etc.)
  - `bloqueado_por_data` — falta col en silver (escalación pendiente)
  - `bloqueado_por_dependencia_externa` — necesita feed externo no ingerido
  - `out_mvp` — fuera de scope por decisión de producto
- **SKU reference:** tabla externa Azure SKU → vCPU + GB-RAM + GB-storage. Mantenida por FinAiOps, refresca mensual desde Azure ARM API.
- **`monthly_spend_by_tag` vs `daily_spend_by_tag`:** tablas gold con costo pivoteado por tag. La primera tiene full history mensual (columna fecha `billing_month`). La segunda fue deployed 2026-05-16 con 35-day rolling window (columna fecha `charge_period_start`).
- **FOCUS 1.0r2:** versión actual de la FinOps Open Cost & Usage Specification soportada estrictamente por FinAiOps.
