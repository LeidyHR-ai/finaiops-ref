# Diseño del Explorer — auto-servicio de análisis de costo

**Autor:** Juan Pérez (juan.perez@ti724.com)
**Fecha:** 2026-05-12
**Estado:** Aprobado (decisiones de diseño cerradas en brainstorming, pendiente plan de implementación)

---

## Resumen

Página nueva en la app llamada **Explorer**. Permite a un usuario no programador construir consultas libres sobre datos de costo FOCUS — eligiendo rango de fechas, granularidad, métrica, filtros y agrupación — y ver el resultado como gráfico de barras apiladas + tabla pivote, con opción de exportar a CSV/Excel.

Inspiración funcional: AWS Cost Explorer. Pensado para reducir la dependencia del chat AI cuando la pregunta es estructurada y repetible.

---

## Alcance estricto

- Trabajamos contra **FOCUS 1.0r2** (export oficial de Azure Cost Management).
- El Explorer expone únicamente las **43 columnas oficiales de FOCUS 1.0r2**. No se exponen extensiones de Azure (Marketplace, CapacityReservation) ni columnas de FOCUS 1.1+. Si en el futuro Microsoft promueve nuestro export a 1.1, será trabajo separado.
- **NO se modifica** la doc del chat (`apps/web/src/lib/anthropic/prompts/schema.ts`). El Explorer es independiente del Chat y mantiene su propia lista de columnas. La deuda del chat (alucinación de columnas) se aborda en trabajo aparte.

---

## Decisiones de diseño cerradas

| Decisión                    | Valor                                                                                                                                                          |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Nombre**                  | Explorer                                                                                                                                                       |
| **Ubicación**               | Página propia en sidebar izquierda (junto a Overview, Spending, Trends, Anomalies, Tag Quality). Ocupa todo el ancho central. Chat sigue intacto a la derecha. |
| **Métrica**                 | Toggle entre `EffectiveCost` y `BilledCost`                                                                                                                    |
| **Granularidad**            | Día / Semana / Mes                                                                                                                                             |
| **Rango**                   | Presets (Últimos 7/30/90, Mes actual, Año actual) + rango personalizado                                                                                        |
| **Agrupar por**             | Una sola dimensión a la vez (estilo Cost Explorer)                                                                                                             |
| **Modo de filtros**         | Multi-filtro combinable: cualquier combinación de columnas FOCUS, valores tomados de la base real vía `SELECT DISTINCT`                                        |
| **Visualización**           | Stacked Bar (gráfico) + Tabla Pivote (filas = fecha, columnas = grupo). Top 20 series; resto en "Otros"                                                        |
| **Exportar**                | CSV de la tabla pivote + Excel con hoja de metadatos                                                                                                           |
| **Tags**                    | Sólo a nivel mensual (limitación aceptada para v1)                                                                                                             |
| **Historial sin penalidad** | 90 días (subir `daily_spend_fact` de 35 → 90)                                                                                                                  |
| **Historial con penalidad** | Más de 90 días o columnas fuera de gold → lee `silver_focus_cost`, muestra mensaje "leyendo histórico…"                                                        |

---

## Estructura visual

```
┌─────────────────────────────────────────────────────────────────────────┐
│ Topbar (compartido)                                                     │
├──────┬──────────────────────────────────────────────────────┬───────────┤
│      │ ┌─ Controles ─────────────────────────────────────┐ │           │
│ Side │ │ Rango ▾  Gran. ▾  Métrica ▾  Agrupar por ▾  ⤓ │ │  Chat     │
│ bar  │ └─────────────────────────────────────────────────┘ │  (panel   │
│      │ ┌─Filtros─┬────────────────────────────────────────┐│  derecho  │
│ +Ex  │ │ Sub × │ │ Gráfico barras apiladas                ││  intacto) │
│ plo  │ │ Reg × │ │                                        ││           │
│ rer  │ │ +Add  │ │                                        ││           │
│      │ │       │ ├────────────────────────────────────────┤│           │
│      │ │       │ │ Tabla pivote                           ││           │
│      │ │       │ │                                        ││           │
│      │ └───────┴─────────────────────────────────────────┘ │           │
└──────┴──────────────────────────────────────────────────────┴───────────┘
```

**Barra de controles (arriba):** Rango de fechas con presets, granularidad (Día/Semana/Mes), métrica (EffectiveCost / BilledCost), selector de "agrupar por" (single dimension), botones de exportar (CSV/Excel).

**Panel de filtros (izquierda):** Chips con los filtros activos. Botón "+ Agregar filtro" abre un selector con las columnas FOCUS organizadas en grupos (ver siguiente sección). Cada chip permite cambiar valores o eliminarse.

**Gráfico (centro arriba):** Barras apiladas. Eje X = fecha. Series = valores de la dimensión "agrupar por". Top 20 series; el resto se agrupa como "Otros". Si no hay agrupación, una sola barra por período con el total.

**Tabla pivote (centro abajo):** Filas = fechas, columnas = valores de "agrupar por", celdas = monto, columna final = total por fila. Ordenable por cualquier columna. Paginada (50 filas por página).

**Avisos visibles:**

- Si se pide Tags con granularidad ≠ Mes → banner amarillo _"Las tags sólo funcionan a nivel mensual. Cambia granularidad a Mes para usarlas."_ Las tags quedan deshabilitadas.
- Si la consulta tarda > 2s → mensaje _"Consulta amplia, leyendo el archivo histórico — un momento…"_.

---

## Columnas FOCUS 1.0r2 expuestas (43)

### Como dimensión de tiempo (4 columnas — usadas por el selector de rango y granularidad, no como filtros separados)

- `ChargePeriodStart`, `ChargePeriodEnd`
- `BillingPeriodStart`, `BillingPeriodEnd`

### Como métrica (4 columnas — selectable como Y-axis; v1 expone toggle de las 2 primeras, las otras 2 quedan disponibles a futuro)

- `BilledCost` (v1)
- `EffectiveCost` (v1, default)
- `ListCost`
- `ContractedCost`

### Como filtros y "agrupar por" (31 columnas categóricas)

**Identidad (4)**

- `BillingAccountId`, `BillingAccountName`
- `SubAccountId`, `SubAccountName`

**Servicio / región (5)**

- `ServiceName`, `ServiceCategory`
- `RegionId`, `RegionName`, `AvailabilityZone`

**Recurso (3)**

- `ResourceId`, `ResourceName`, `ResourceType`

**Tipo de cargo (4)**

- `ChargeCategory` (Usage / Tax / Credit / Adjustment)
- `ChargeClass`, `ChargeFrequency`, `ChargeDescription`

**Precio / unidad (3)**

- `PricingCategory`, `PricingUnit`, `ConsumedUnit`

**Moneda (1)**

- `BillingCurrency`

**Factura / proveedor / publisher (3)**

- `InvoiceIssuerName`
- `ProviderName`
- `PublisherName`

**Compromisos / descuentos (5)**

- `CommitmentDiscountCategory`, `CommitmentDiscountId`, `CommitmentDiscountName`, `CommitmentDiscountStatus`, `CommitmentDiscountType`

**SKU (2)**

- `SkuId`, `SkuPriceId`

**Tags (1, especial — sólo Mes)**

- `Tags` — granularidad mensual obligatoria

### Columnas numéricas no expuestas como filtro en v1 (4)

- `ListUnitPrice`, `ContractedUnitPrice`, `PricingQuantity`, `ConsumedQuantity` — son decimales. Filtrar por rango numérico queda para v2 si surge la necesidad. En v1 aparecen como columnas en la tabla pivote cuando son la métrica seleccionada, pero no se filtra por ellas.

**Total**: 4 fechas (eje temporal) + 4 costos (métricas) + 4 numéricas (no filtrables v1) + 31 categóricas filtrables = 43 columnas FOCUS 1.0r2 cubiertas.

### Garantía de no-alucinación

- Cada dimensión expuesta como filtro o agrupación tiene una **consulta real** detrás (`SELECT DISTINCT <columna> FROM <tabla> ...`) que alimenta el dropdown de valores. Si la columna no existe en la tabla, el filtro no aparece — no se sirve un selector vacío ni un nombre de columna inventado.
- La lista de las 43 columnas vive en una constante TypeScript del Explorer (`apps/web/src/lib/explorer/focus-columns.ts`). Al construir cada query, se valida que la columna esté en esa constante; si no, la query no se ejecuta.

---

## Ruteo de tablas (transparente al usuario)

El Explorer escoge qué tabla consulta según los filtros, el rango y la granularidad:

| Caso                                                                                                         | Tabla                        | Comentario                             |
| ------------------------------------------------------------------------------------------------------------ | ---------------------------- | -------------------------------------- |
| Rango ≤ 90 días + dimensiones disponibles en gold (subscription, service, region, charge category, currency) | `daily_spend_fact` (90 días) | Rápido (<2s). Requiere bump 35→90      |
| Cualquier columna fuera de la gold (resource, sku, marketplace, etc.)                                        | `silver_focus_cost`          | Más lento, banner "leyendo histórico…" |
| Rango > 90 días                                                                                              | `silver_focus_cost`          | Más lento                              |
| Granularidad mensual con dimensiones gold                                                                    | `monthly_spend_fact`         | Rápido                                 |
| Granularidad mensual + Tag                                                                                   | `monthly_spend_by_tag`       | Rápido                                 |

El usuario no necesita saber qué tabla se usa. Sólo ve velocidad y un eventual aviso de carga.

---

## Cambio de infraestructura requerido

- **Subir retención de `daily_spend_fact` de 35 a 90 días** en el pipeline de Fabric (modelo gold). Es un cambio en el ETL gold. Debe estar mergeado antes de que el Explorer salga a producción, o el Explorer caerá a `silver_focus_cost` para rangos de 36-90 días.
- Trabajo propio, fuera del scope de código frontend del Explorer.

---

## Exportar

- **CSV**: serialización directa de la tabla pivote, separador `,`, encoding UTF-8 con BOM (Excel lo reconoce sin pelear).
- **Excel (xlsx)**: dos hojas. (1) "Data" = tabla pivote. (2) "Query" = metadatos: rango, granularidad, métrica, filtros aplicados, agrupación, fecha de generación, usuario.

Ambos exportes generan en el servidor (Next.js Route Handler) para evitar bloqueos en el cliente con consultas grandes.

---

## Fuera de alcance (v1)

- Tags a nivel día/semana (requiere construir tabla diaria de tags — ~2-3 días extra).
- Multi-dimensión pivote (filas y columnas a la vez).
- Gráficos donut, línea, treemap.
- Vistas guardadas / favoritos.
- Conversión automática entre monedas.
- Comparar período vs período anterior (delta).
- Filtros por rango numérico (`ListUnitPrice` entre $X y $Y).
- Exposición de extensiones de Azure (`MarketplacePublisher`, `MarketplaceOffer`, `CapacityReservation*`).
- Exposición de columnas FOCUS 1.1+ (`InvoiceId`, `PublisherType`, `PricingCurrency`, `ServiceProviderName`).
- Modificar el schema del chat (`schema.ts`). Es trabajo separado.

---

## Métricas de éxito

1. Un usuario no programador arma "costo por servicio últimos 30 días, filtrado por suscripción X" en < 1 minuto.
2. 90% de las consultas resuelven en < 5s.
3. Cero consultas que devuelvan "column not found" o que rompan por columna inexistente (la lista hard-coded de 43 lo previene).
4. Las consultas > 5s muestran feedback de carga; no congelan la UI.

---

## Deuda detectada (parked — no se aborda en este trabajo)

Hallazgos surgidos durante el brainstorming del Explorer que NO se arreglan aquí, pero quedan documentados para sesión futura.

### 1. `schema.ts` del chat tiene columnas que no son FOCUS 1.0r2

**Archivo:** `apps/web/src/lib/anthropic/prompts/schema.ts`

**Hallazgo:** El prompt del Chat le dice al LLM que `silver_focus_cost` tiene 50 columnas. Solo 43 son FOCUS 1.0r2 (las oficiales). Las otras 7 son:

| Columna en `schema.ts`      | Estado real                                         | Riesgo                                        |
| --------------------------- | --------------------------------------------------- | --------------------------------------------- |
| `InvoiceId`                 | FOCUS 1.1, NO existe en export Azure CM 1.0r2       | Query del LLM falla con "column not found"    |
| `PublisherType`             | FOCUS 1.1, idem                                     | idem                                          |
| `PricingCurrency`           | FOCUS 1.1, idem                                     | idem                                          |
| `ChargeSubcategory`         | Inventada, no es FOCUS estándar                     | Query del LLM falla                           |
| `MarketplacePublisher`      | Extensión de Azure (real en la tabla pero no FOCUS) | Funciona, pero contradice el "estricto 1.0r2" |
| `MarketplaceOffer`          | Extensión de Azure                                  | idem                                          |
| `CapacityReservationId`     | Extensión de Azure                                  | idem                                          |
| `CapacityReservationStatus` | Extensión de Azure                                  | idem                                          |

**Impacto del usuario:** Cuando el Chat IA genera SQL con cualquiera de las 4 columnas de FOCUS 1.1 o `ChargeSubcategory`, la query revienta contra la tabla real. Síntoma: el chat dice "no pude responder" o muestra error de SQL.

**Fix de raíz propuesto (parked):** Reemplazar la lista hard-coded de columnas en `schema.ts` por descubrimiento en runtime vía `INFORMATION_SCHEMA.COLUMNS` contra `silver_focus_cost` al arrancar el server. El prompt del LLM se construye desde la verdad de la base, no desde un archivo a mano. Estimado: ~1 día.

**Por qué se aparca:** El Explorer no toca el chat; sus queries son hard-coded en TypeScript y ya validan contra la lista de 43 columnas FOCUS 1.0r2. Mezclar las dos cosas inflaba el alcance y consumía contexto. Se aborda en sesión separada.

### Actualización 2026-05-12 — fix paralelo del backfill silver ya aterrizó

La sesión paralela en `~/FOCUS/` cerró la brecha de las 10 columnas no garantizadas (audit completo en `docs/superpowers/specs/2026-05-12-focus-tier-audit.md`). 3 commits:

- `8c84746` — backfill como typed-nulls de las 10 columnas FOCUS 1.0r2 opcionales (más `BillingCurrency` que estaba en el mismo bloque).
- `025ba0d` — respaldo `BillingCurrency ← x_BillingCurrency` cuando Microsoft sólo emite la extensión Azure.
- `13973e6` — `monthly_invoice` reescrita sin depender de `InvoiceId` (FOCUS 1.1).

Verificación allá: 25/25 tests pass. **Pendiente acá**: cuando la pipeline de Fabric corra con este código, validar desde el SQL Endpoint con `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='silver_focus_cost'` que las 43 columnas estén presentes — y entonces el Explorer corre sin riesgo de columna ausente.

La deuda del chat `schema.ts` (4 columnas FOCUS 1.1 + 4 extensiones Azure) sigue parked — es un problema diferente, no se beneficia del fix de `~/FOCUS/`.

---

## Riesgos

| Riesgo                                                                                           | Mitigación                                                                                                      |
| ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| `daily_spend_fact` no se sube a 90 días a tiempo                                                 | El Explorer cae a `silver_focus_cost` para rangos 36-90d. Más lento pero funciona.                              |
| Microsoft cambia el export y alguna columna FOCUS 1.0r2 desaparece de `silver_focus_cost`        | Tests de integración corren consultas representativas en CI; fallan antes del deploy.                           |
| Filtros con muchos valores (ej. `ResourceId` con 10k recursos) ahogan el dropdown                | Dropdown con búsqueda + paginación de 50 valores. Si > 500 valores, se requiere texto libre con autocompletado. |
| Consulta a `silver_focus_cost` con rango de años + agrupación granular agota memoria del cliente | Límite duro de 10k filas en el resultado. Si se excede, banner "Refina filtros o rango."                        |

---

## Próximo paso

Plan de implementación detallado (skill `superpowers:writing-plans`) — cubrirá:

- Estructura de archivos frontend (página, panel de filtros, gráfico, tabla)
- Endpoints API (Route Handlers para datos + exportes)
- Capa de ruteo de tablas
- Lista hard-coded de columnas FOCUS 1.0r2
- Tests de integración con queries representativas
- Coordinación con cambio de infraestructura (bump retención gold)
