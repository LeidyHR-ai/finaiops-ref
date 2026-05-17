# Tags MapType en silver_focus_cost — ¿queryable desde T-SQL en Fabric? (revalidación 2026-05-17)

**Sesión:** exploración técnica, no toca producción.
**Pregunta:** El supuesto histórico (~6 meses) dice "Tags es MapType y NO queryable desde T-SQL; usar `monthly_spend_by_tag` para análisis de tags". ¿Sigue siendo cierto contra la versión actual del SQL endpoint de Fabric?
**Método:** script `apps/web/scripts/explore-tags-maptype.ts` corrido contra `ws-finaiops-prod` (lakehouse `lh_focus_data`, SP `sp_kpi_reader_test`, ventana últimos 7 días).

---

## 1. Resultado neto

**No es queryable. La afirmación histórica se sostiene.**

El SQL endpoint de Fabric **no expone la columna `Tags`** del Delta subyacente. Toda referencia desde T-SQL devuelve el mismo error:

```
Invalid column name 'Tags'.
```

Esto vale para los seis vectores que probé (columna directa, brackets, alias con schema, `JSON_VALUE`, `OPENJSON`, `CAST/CONVERT`). Y vale también para los catálogos del propio endpoint: ni `INFORMATION_SCHEMA.COLUMNS` ni `sys.columns` listan `Tags` (ni nada que contenga la palabra "tag") como columna de `silver_focus_cost`.

El dato existe en Delta (lo construye el notebook Spark que alimenta `monthly_spend_by_tag` y `daily_spend_by_tag`). La limitación es exclusivamente del SQL endpoint poliglota de Fabric Lakehouse, que no traduce el tipo `MAP<STRING,STRING>` a T-SQL.

---

## 2. Patrón ganador

**Ninguno.** Los 11 vectores probados se reparten así:

| # patrones                        | Resultado                                                       |
| --------------------------------- | --------------------------------------------------------------- |
| 4 ok (catálogos + SELECT \*)      | Confirman que `Tags` no está en el schema visible del endpoint. |
| 7 fail (toda referencia a `Tags`) | Mismo error `Invalid column name 'Tags'`.                       |

Detalle completo en el apéndice.

---

## 3. Performance observada

No hubo performance que medir contra `Tags` (ninguna query corrió). Lo que sí se midió contra `silver_focus_cost` sin tocar Tags:

- `INFORMATION_SCHEMA.COLUMNS` primera llamada: **12.8s** (cold cache del endpoint).
- Mismo query en segunda llamada: **208ms**.
- `sys.columns`: **245ms**.
- `SELECT TOP 1 *` con filtro de 7 días: **4.6s** (devuelve las 104 columnas para una fila).

La penalidad de cold cache del SQL endpoint (~10s) es algo a tener presente para cualquier feature que dispare la primera query del día, pero no se relaciona con Tags.

---

## 4. Limitaciones / dónde queda el problema

1. **El SQL endpoint de Fabric oculta columnas MapType.** No es un bug del producto ni del pipeline FOCUS: es comportamiento de la capa SQL analytics de Fabric Lakehouse. Las columnas con tipo `MAP<...>` simplemente no aparecen en el catálogo expuesto a T-SQL.
2. **No hay escape hatch en T-SQL.** Las funciones nativas para JSON (`JSON_VALUE`, `OPENJSON`) y los casts genéricos no rescatan la columna porque el optimizador la rechaza antes de evaluarlas — falla en parse, no en ejecución.
3. **El dato sí está intacto en Delta.** Un notebook Spark podría hacer `df.select(col("Tags")["Application_Service"])` sin problemas. Pero **no se probó en notebook** en esta sesión (regla del prompt: solo SQL endpoint, no modificar pipeline).
4. **Camino B inline directo sobre `silver_focus_cost` queda descartado.** No se puede expandir Tags inline en la misma query que combina dimensiones no-tag (ServiceName, RegionId, etc.) si pasa por el SQL endpoint.

---

## 5. Recomendación para el camino B del Explorer

**El camino B necesita un JOIN entre `silver_focus_cost` y la tag table apropiada — exactamente como STATE.md ya lo tiene anotado como deuda P3.** El finding de esta sesión no abre una vía corta; la confirma.

Dos opciones, en orden de menor a mayor cambio:

### Opción A — JOIN con tag table, condición `tag_key = '<específico>'` (recomendada hoy)

Esta es la solución que ya está en STATE.md como deuda P3 del Explorer (sección "Explorer: camino B"). Cuando el usuario combina un tag con una dim no-tag (ej. `tag_key=Application_Service` + `ServiceName=Microsoft.Compute`), el Explorer arma:

```sql
SELECT s.ServiceName, t.tag_value AS app_service, SUM(s.EffectiveCost) AS cost
FROM silver_focus_cost s
LEFT JOIN daily_spend_by_tag t
  ON DATE(s.ChargePeriodStart) = t.charge_period_start
 AND s.SubAccountId             = t.sub_account_id
 AND s.BillingCurrency          = t.billing_currency
 AND t.tag_key = 'Application_Service'   -- ← clave: evita tag-row explosion
WHERE s.ChargePeriodStart >= ...
GROUP BY s.ServiceName, t.tag_value
```

La condición `tag_key='<específico>'` es lo que evita el problema de tag-row explosion: sin ella, cada fila de silver se multiplicaría por la cantidad de tag_keys distintos (46 en TI724 prod hoy) y los `SUM()` reportarían inflados.

**Costo estimado:** ~2-3 hrs de implementación + UX (forzar selección de tag_key cuando hay mezcla, hint en el filter popover). Cuando se shipa, se retira `assertTagCompatibleColumns` del `explorer.ts` (camino A).

**Ventajas:** no toca pipeline. Las tag tables ya existen y están validadas.

**Limitación:** la cobertura temporal de `daily_spend_by_tag` son los últimos 35 días (rolling window). Para queries más viejas hay que caer a `monthly_spend_by_tag`, lo cual ya está implementado en el resolver actual.

### Opción B — Pedirle a `~/FOCUS/` que materialice `Tags_json NVARCHAR(MAX)` en silver

Si en el futuro Juan quiere acercarse al ideal de "Tags queryable inline contra silver", la única vía es **un cambio en el pipeline**: añadir al notebook silver una columna serializada del Map a JSON string. Algo equivalente a:

```python
df = df.withColumn("Tags_json", to_json(col("Tags")))
```

Eso expone una columna NVARCHAR (tipo nativo) al SQL endpoint, y desbloquea:

```sql
JSON_VALUE(Tags_json, '$.Application_Service') AS app_service
CROSS APPLY OPENJSON(s.Tags_json) t
```

**Lo que esto cambia frente a hoy:** elimina la necesidad del JOIN con tag tables para casos simples (querie a tags + dims no-tag desde silver directo). Las tag tables seguirían siendo útiles para queries pre-agregadas full-history sin escanear silver.

**Lo que NO cambia:** sigue siendo pipeline change. No es la "mini-revolución sin tocar `~/FOCUS/`" que motivaba la exploración.

**Recomendación concreta para Juan:**

1. **Para shippear el camino B ya:** Opción A. Cubre el 100% del caso de uso (mezcla tag con no-tag dims), el pipeline está intacto, el approach está documentado en STATE.md.
2. **Para considerar en una sesión futura con FOCUS:** evaluar la Opción B. Si emergen 3+ features que querrían Tags inline (ej. chat AI generando queries libres, exports custom, drill-down con tag arbitrario), entonces pedirle a `~/FOCUS/` añadir `Tags_json NVARCHAR(MAX)` es un cambio aislado (una línea en el notebook silver) y baja la fricción de manera persistente.

No hay un tercer camino: el SQL endpoint de Fabric simplemente no abre MapType y no hay sintaxis especial para forzarlo.

---

## 6. Apéndice — log completo de queries

Ejecutado con `cd apps/web && KV_FINAIOPS_URI=https://kv-finaiops-prod.vault.azure.net KV_FABRIC_URI=https://kv-finaiops-prod.vault.azure.net pnpm exec tsx scripts/explore-tags-maptype.ts`.

### Fase 0 — Inspección del catálogo

| Paso | Query                                                                                                                                    | Resultado                                                                                        | ms           |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ------------ |
| 0a   | `SELECT … FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='silver_focus_cost' AND LOWER(COLUMN_NAME) LIKE '%tag%'`                      | **0 filas**                                                                                      | 12798 (cold) |
| 0b   | `… AND COLUMN_NAME='Tags'`                                                                                                               | **0 filas**                                                                                      | 208          |
| 0c   | `SELECT … FROM sys.columns c JOIN sys.types t … WHERE c.object_id=OBJECT_ID('silver_focus_cost') AND LOWER(c.name) LIKE '%tag%'`         | **0 filas**                                                                                      | 245          |
| 0d   | `SELECT TABLE_NAME, TABLE_TYPE FROM INFORMATION_SCHEMA.TABLES WHERE LOWER(TABLE_NAME) LIKE '%tag%' OR LOWER(TABLE_NAME) LIKE '%silver%'` | 3 filas: `daily_spend_by_tag`, `monthly_spend_by_tag`, `silver_focus_cost` (BASE TABLE en los 3) | 232          |

**Lectura:** el SQL endpoint no reporta ninguna columna con "tag" en su nombre dentro de `silver_focus_cost`. Las únicas tablas con "tag" son las dos materializadas por el pipeline (`daily_spend_by_tag`, `monthly_spend_by_tag`).

### Fase 1 — Referencias directas a Tags

| Paso | Query                                                                                            | Resultado                                |
| ---- | ------------------------------------------------------------------------------------------------ | ---------------------------------------- |
| 1    | `SELECT TOP 10 Tags FROM silver_focus_cost WHERE ChargePeriodStart >= DATEADD(day,-7,GETDATE())` | ❌ `Invalid column name 'Tags'.` (189ms) |
| 1b   | `SELECT TOP 10 [Tags] FROM silver_focus_cost WHERE …`                                            | ❌ `Invalid column name 'Tags'.` (198ms) |
| 1c   | `SELECT TOP 10 s.Tags FROM dbo.silver_focus_cost s WHERE …`                                      | ❌ `Invalid column name 'Tags'.` (191ms) |

### Fase 2 — JSON_VALUE / OPENJSON

| Paso | Query                                                                                                            | Resultado                                |
| ---- | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| 2a   | `SELECT TOP 10 JSON_VALUE(Tags,'$.Application_Service'), BilledCost FROM silver_focus_cost WHERE …`              | ❌ `Invalid column name 'Tags'.` (238ms) |
| 2b   | `SELECT TOP 10 t.[key], t.[value], s.BilledCost FROM silver_focus_cost s CROSS APPLY OPENJSON(s.Tags) t WHERE …` | ❌ `Invalid column name 'Tags'.` (199ms) |

### Fase 3 — CAST / CONVERT

| Paso | Query                                                                       | Resultado                                |
| ---- | --------------------------------------------------------------------------- | ---------------------------------------- |
| 3a   | `SELECT TOP 10 CAST(Tags AS NVARCHAR(MAX)) FROM silver_focus_cost WHERE …`  | ❌ `Invalid column name 'Tags'.` (223ms) |
| 3b   | `SELECT TOP 10 CONVERT(NVARCHAR(MAX), Tags) FROM silver_focus_cost WHERE …` | ❌ `Invalid column name 'Tags'.` (239ms) |

### Fase 4 — Sondeo runtime con SELECT \*

| Paso | Query                                                                                        | Resultado                                                    |
| ---- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| 4    | `SELECT TOP 1 * FROM silver_focus_cost WHERE ChargePeriodStart >= DATEADD(day,-7,GETDATE())` | ✅ 1 fila, **104 columnas**, ninguna llamada `Tags` (4642ms) |

Las 104 columnas devueltas se reparten como ya quedó documentado en STATE.md (sección Capa de datos):

- 43 columnas FOCUS 1.0r2 con nombre canónico o renombrado v1.3 (sin Tags).
- 9 columnas post-1.0r2 (`InvoiceId`, `PricingCurrency`, `PublisherType`, `MarketplacePublisher`, `MarketplaceOffer`, `AvailabilityZone`, `CapacityReservationId`, `CapacityReservationStatus`, `ChargeSubcategory`).
- 52 extensiones Azure (`x_*`).

Una fila muestra de TI724 prod: storage account `pruebadavivieda` en sub `TI724-AI-PRUEBAS`, costo `$0.00016632`, RG `RG_AI_PRUEBAS`, region `eastus2`. Datos reales y consistentes.

### Fase 5 — Performance test con groupBy sobre 7 días (sólo se hubiera medido si algún patrón surgía)

| Paso | Query                                                                                                                                                             | Resultado                                |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| 5a   | `SELECT JSON_VALUE(Tags,'$.Application_Service'), SUM(EffectiveCost) FROM silver_focus_cost WHERE … GROUP BY JSON_VALUE(Tags,'$.Application_Service') ORDER BY …` | ❌ `Invalid column name 'Tags'.` (186ms) |
| 5b   | `SELECT t.[key], t.[value], SUM(s.EffectiveCost) FROM silver_focus_cost s CROSS APPLY OPENJSON(s.Tags) t WHERE … GROUP BY t.[key], t.[value] ORDER BY …`          | ❌ `Invalid column name 'Tags'.` (185ms) |

### Fase 6 — Camino B inline (target del experimento)

| Paso | Query                                                                                                                                                                                              | Resultado                                |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| 6    | `SELECT TOP 50 JSON_VALUE(Tags,'$.Application_Service'), ServiceName, SUM(EffectiveCost) FROM silver_focus_cost WHERE … GROUP BY JSON_VALUE(Tags,'$.Application_Service'), ServiceName ORDER BY …` | ❌ `Invalid column name 'Tags'.` (188ms) |

Esta era la query "ideal" del camino B: combinar dimensión tag con dimensión no-tag (ServiceName) en una sola query inline contra silver, sin tocar las tag tables. **No corre.** Confirma que el camino B requiere o JOIN con tag table (Opción A) o cambio en pipeline para materializar `Tags_json` (Opción B).

---

## Anexo — re-correr esta verificación a futuro

```bash
cd ~/FinAiOps/apps/web
KV_FINAIOPS_URI=https://kv-finaiops-prod.vault.azure.net \
KV_FABRIC_URI=https://kv-finaiops-prod.vault.azure.net \
pnpm exec tsx scripts/explore-tags-maptype.ts
```

Si Microsoft añade soporte MapType en T-SQL en un futuro release de Fabric, este script va a empezar a devolver verde en alguno de los pasos 1–6 y vale la pena revisitar la recomendación.
