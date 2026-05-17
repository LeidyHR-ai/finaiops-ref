# `sku_reference` — schema requerido (NO construido todavía)

> **Curador:** focus-formula-curator · **Ronda:** 3 · **Fecha:** 2026-05-16
>
> Este documento describe el **shape esperado** del reference table externa `sku_reference`, requerido por las fórmulas `FOCUS-DERIVED-02` (Cost per Core-Hour) y `FOCUS-DERIVED-04` (Cost per GB-RAM-Hour). **NO construyo la tabla** — eso queda para el data engineer o repo `~/FOCUS` cuando se priorice el path (b).
>
> **Decisión raíz (memoria del usuario `user_finops_thesis_unit_cost`):** unit cost granular técnico (core / GB-RAM / GB-storage) es preferible a VM-level. Path (b) reference table elegido; path (c) "Cost per VM-Hour by SKU" descartado.

## 1. Campos requeridos

| Campo              | Tipo    | Required         | Descripción                                                                                                                                                                              | Usado en                          |
| ------------------ | ------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | -------------------------------------------------------------------------------------------- | ------------------ |
| `sku_id`           | string  | sí               | PK. Identificador único del SKU — debe alinearse 1:1 con `silver_focus_cost.SkuId`.                                                                                                      | JOIN key                          |
| `family`           | string  | sí               | Familia de SKU (ej. `Standard_D`, `Standard_F`, `Standard_E`). Usado para agrupar SKUs equivalentes en análisis y para fallback cuando `sku_id` exacto no se encuentra.                  | Reporting / agrupación            |
| `vcpu_count`       | integer | sí (compute)     | Número de vCPUs del SKU. Denominador de FOCUS-DERIVED-02.                                                                                                                                | FOCUS-DERIVED-02                  |
| `memory_gb`        | numeric | sí (compute)     | Memoria RAM en GiB (IEC binary). Denominador de FOCUS-DERIVED-04.                                                                                                                        | FOCUS-DERIVED-04                  |
| `storage_gb_local` | numeric | opcional         | Storage local efímero (SSD/HDD on-host) que el SKU incluye. Útil para análisis de "compute con storage incluido" — algunos SKUs (Lsv3, Easv5) traen storage local relevante en el costo. | Reporting (no es denominador hoy) |
| `storage_type`     | string  | opcional         | Tipo de storage local: `null`, `SSD`, `Premium SSD`, `NVMe`, `HDD`.                                                                                                                      | Reporting / filtering             |
| `gpu_count`        | integer | opcional         | Número de GPUs del SKU (0 para SKUs no-GPU). Habilita una futura `FOCUS-DERIVED-0X Cost per GPU-Hour`.                                                                                   | Reserva futura                    |
| `gpu_memory_gb`    | numeric | opcional         | Memoria GPU agregada en GiB.                                                                                                                                                             | Reserva futura                    |
| `network_gbps`     | numeric | opcional         | Bandwidth de red garantizado (Gbps).                                                                                                                                                     | Reporting                         |
| `cloud_provider`   | enum    | sí (multi-cloud) | `azure`                                                                                                                                                                                  | `aws`                             | `gcp`. En FinAiOps single-tenant TI724 hoy = `azure` siempre. Required cuando se generalice. | Multi-cloud futuro |
| `region_id`        | string  | opcional         | Algunos SKUs tienen disponibilidad regional limitada o specs distintos por región. Generalmente NULL (specs son globales).                                                               | Edge case                         |
| `is_active`        | boolean | sí               | `true` si Azure todavía vende el SKU; `false` si está deprecated. Permite filtrar análisis a SKUs comprables.                                                                            | Lifecycle                         |
| `introduced_at`    | date    | opcional         | Fecha en que Azure publicó el SKU. Útil para correlacionar con cambios de spend.                                                                                                         | Reporting                         |
| `deprecated_at`    | date    | opcional         | NULL si activo; fecha si Azure lo deprecó.                                                                                                                                               | Lifecycle                         |
| `source_version`   | string  | sí               | Versión del catálogo Azure ARM API en la que se materializó la fila (timestamp o hash). Trazabilidad.                                                                                    | Auditoría                         |

## 2. Origen de los datos

**Single-tenant Azure (hoy en FinAiOps):**

- **API canónica:** `Microsoft.Compute/skus` REST endpoint (`GET https://management.azure.com/subscriptions/{sub}/providers/Microsoft.Compute/skus?api-version=2021-07-01`).
  - Trae `name` (SKU id), `capabilities` (array con `vCPUs`, `MemoryGB`, `MaxDataDiskCount`, `PremiumIO`, etc.), `family`, `locations`, `restrictions`.
  - Requiere SP con permiso `Microsoft.Compute/skus/read` sobre alguna sub.
- **Alternativa:** Azure Retail Prices API + parseo de `skuName` — más frágil pero no requiere auth para la parte de specs.
- **Catálogo público:** Microsoft docs publican specs por VM family (`/azure/virtual-machines/sizes-...`). Útil como fallback humano para SKUs nuevos.

**Multi-cloud futuro (cuando aplique):**

- **AWS:** EC2 `DescribeInstanceTypes` API (`ec2:DescribeInstanceTypes`). Campos equivalentes: `VCpuInfo.DefaultVCpus`, `MemoryInfo.SizeInMiB`, `InstanceStorageInfo.TotalSizeInGB`.
- **GCP:** Compute Engine Machine Types API (`compute.machineTypes.list`). Campos: `guestCpus`, `memoryMb`, `imageSpaceGb`.
- **Multi-cloud row:** misma tabla `sku_reference`, distinto `cloud_provider`. Generalización limpia.

## 3. Cadencia de actualización

| Evento                            | Cadencia                                                                      | Acción                                                                                                                                    |
| --------------------------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Azure libera nuevos SKUs          | Varias veces al año (sin calendario fijo — Build, Ignite, releases de family) | Refrescar tabla. SKUs nuevos pueden aparecer en `silver_focus_cost` antes de estar en el reference → política de SKUs no mapeados aplica. |
| Azure deprecia SKUs               | Anuncio típicamente 12-18 meses antes del retirement                          | Marcar `is_active=false`, `deprecated_at=<fecha>`. No borrar la fila (queremos preservar specs históricos para análisis retroactivo).     |
| Cambio de specs en mismo `sku_id` | **Muy raro** (Azure típicamente lanza un nuevo SKU si cambian specs)          | Si pasa, versionar con `source_version` y mantener histórico. Documentar el caso.                                                         |

**Recomendación práctica:** **refresh semanal** automatizado (cron) + alerta de SKUs huérfanos (presentes en `silver_focus_cost.SkuId` y ausentes en `sku_reference`). Quien implementa decide el cron exacto.

## 4. Política de SKUs no mapeados

**Decisión:** **null preferido (NO error, NO estimación)**.

| Opción                        | Decisión     | Justificación                                                                                                                                                                     |
| ----------------------------- | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **(a) Devolver NULL**         | **ADOPTADA** | Honestidad sobre el dato. Las fórmulas FOCUS-DERIVED-02/04 ya manejan NULL con NULLIF y propagan NULL al resultado. El feature muestra "(unmapped)" en lugar de inventar números. |
| (b) Throw error               | Rechazada    | Rompe la query entera por un SKU nuevo (ej. una family recién lanzada). Inaceptable para un dashboard prod.                                                                       |
| (c) Estimar por family        | Rechazada    | Familias Azure tienen variantes con specs muy distintos (B1ms vs B12ms). Estimar es mentir.                                                                                       |
| (d) Estimar por tier promedio | Rechazada    | Mismo problema que (c).                                                                                                                                                           |

**Operacional:**

1. Logear SKUs huérfanos a `sku_reference_orphans(sku_id, first_seen_at, charge_count, cost_sum)` cada refresh.
2. Alerta cuando `cost_sum` de huérfanos supera un threshold (ej. $1k/mes) — el dato faltante está distorsionando un análisis material.
3. Quien hace mantenimiento agrega manualmente o vía API el SKU al reference cuando aparece en la lista de huérfanos.

## 5. Generalización multi-cloud (futuro Fase 1+)

**Modelo single-table:** misma tabla `sku_reference` con `cloud_provider` como dimensión. Distintos `sku_id` por provider, mismo schema de columnas técnicas.

**Issue de unidades:**

- Azure expone `MemoryGB` (decimal GB).
- AWS expone `MemoryInfo.SizeInMiB` (binary MiB).
- GCP expone `memoryMb` (decimal MB).

**Decisión recomendada:** normalizar **todo a GiB binary IEC** en la columna `memory_gb` (sí, el nombre es confuso — `memory_gib` sería más preciso, pero rompe convención SQL snake_case-corta). Documentar el unit en el column comment.

**Issue de naming convention:**

- Azure: `Standard_D8s_v5`.
- AWS: `m6i.2xlarge`.
- GCP: `n2-standard-8`.

Cada uno es su propio espacio de nombres. El `family` se interpreta dentro del scope del `cloud_provider`. No hay PK colisión porque `sku_id` ya es único globalmente (los formatos son disjointos), pero la PK compuesta `(cloud_provider, sku_id)` es más segura para evitar accidentes de mapping.

## 6. Política multi-tenant (futuro Fase 1+)

**Decisión recomendada: tabla global (NO per-tenant)**.

**Razón:** las specs técnicas de un SKU no cambian entre tenants — un `Standard_D8s_v5` siempre tiene 8 vCPU y 32 GiB de RAM, no importa quién lo compre. Mantener una tabla global y compartirla entre tenants:

- Evita duplicación masiva (Azure tiene ~600 SKUs activos; × N tenants × M familias = explosión innecesaria).
- Mantenimiento centralizado: un solo refresh job, una sola fuente de verdad.
- Multi-tenant queries joinean `silver_focus_cost` (que sí es per-tenant) contra `sku_reference` global.

**Excepción posible:** custom SKUs / reservations dedicadas con specs negociadas. **No aplica hoy** y es poco común en Azure (más típico en AWS Dedicated Hosts o GCP sole-tenant nodes). Si aparece, agregar columna `tenant_id` nullable: `null` = SKU público del provider, valor = SKU custom de ese tenant.

## 7. Integración con `silver_focus_cost`

- **JOIN key:** `sku_reference.sku_id = silver_focus_cost.SkuId` (LEFT JOIN — preservar todos los charges aunque el SKU no esté mapeado).
- **NO modificar `silver_focus_cost`.** El reference table vive aparte (en Fabric, Postgres, o como vista materializada — decide el data engineer).
- **Para Chat AI / Explorer:** el schema bridge (`schema.ts`) debe declarar `sku_reference` como tabla joinable. **Refactor parqueado hasta FOCUS 1.2** (ver STATE.md §Deuda) — antes de implementar las fórmulas en producto, hay que desbloquearlo.

## 8. Lo que NO entrega este documento

- **NO construyo la tabla.** No corro la API de Azure, no ETL-eo nada, no commit-eo datos.
- **NO decido en qué store vive** (Fabric Lakehouse Delta, Postgres Flex, JSON estático en repo). Es decisión del data engineer.
- **NO ejecuto verificación contra prod.** Específicamente, NO confirmé que `silver_focus_cost.SkuId` tenga los mismos valores que devuelve `Microsoft.Compute/skus.name`. **`[inferencia]`** — Azure CM exports usan el `name` del SKU como `SkuId` en el dataset FOCUS, pero puede haber casos edge (Marketplace SKUs, third-party VMs, ImageReference custom) donde el SkuId no matchea 1:1. Verificación operacional al data engineer.

## 9. Próximos pasos sugeridos (orden de prioridad)

1. **Data engineer:** verificar que `silver_focus_cost.SkuId` matchea `Microsoft.Compute/skus.name` con muestra de 100 SKUs reales en prod. Output: tasa de match.
2. **Si tasa de match es alta (>90%):** construir la tabla `sku_reference` materializando el output de `Microsoft.Compute/skus` para subs de TI724.
3. **Si tasa de match es baja:** investigar la divergencia (Marketplace, custom images) y decidir si vale la pena el path (b) o pivotar a (c) proxy.
4. **Independiente:** desbloquear refactor de `schema.ts` para que Chat AI pueda joinear `sku_reference` en queries.
5. **Operación continua:** cron de refresh + monitor de huérfanos.

---

**`[inferencia]` resumen final:** asumí que `silver_focus_cost.SkuId` tiene granularidad de SKU-name de Azure (`Standard_D8s_v5`) y no de SKU-id GUID. La spec FOCUS define `SkuId` como "Identifier defined by the Provider", y Azure usa el name como identificador en exports — pero hay que verificarlo con datos reales antes de construir la tabla.
