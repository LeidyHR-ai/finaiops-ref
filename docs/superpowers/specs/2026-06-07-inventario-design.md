# Diseño del feature Inventario — capa 0 + capa 1

**Autor:** Juan Pérez (juan.perez@ti724.com)
**Fecha:** 2026-06-07
**Estado:** Aprobado en brainstorming, pendiente plan de implementación
**Cubre:** V1 del menú Inventario (auditoría operativa + caza de obsoletos). V2 (drilldown de dependencias) y V3 (TCO proyectado + unit economics por recurso) se posponen a sesiones futuras sobre la misma fundación.

---

## Resumen

Nuevo menú "Inventario" en FinAiOps que entrega el inventario completo de recursos Azure de las 7 subscriptions, con foco en **fecha de creación**, **tiempo de vida**, **TCO histórico** y **señales accionables** (untagged, apagado pero pagando, +1 año, nuevos del mes). FOCUS es un spec de billing — no trae fecha de creación de recurso ni estado en vivo — así que la fuente principal es **Azure Resource Graph** (KQL, gratuito), sincronizada cada 2h a una tabla nueva en Postgres (`azure_inventory`), y JOINed en runtime con `silver_focus_cost` para los datos de costo.

V1 cierra dos de los cuatro jobs de uso planteados (auditoría operativa y caza de obsoletos) y deja la fundación de datos lista para V2 (dependencias) y V3 (proyecciones de TCO).

---

## Filosofía

Cinco principios que aterrizan los de PRODUCT.md a este feature.

1. **Unit cost primero, totales después.** La columna `$ TCO` (histórico desde creación) y la columna `Edad` están adyacentes adrede — un recurso de 412 días que costó $11K es un ratio que el FinOps lead lee de un vistazo, sin abrir nada. Es la unidad económica del feature.
2. **Datos primero, narrativa segunda.** La página arranca con la tabla. Sin KPI tiles arriba, sin hero metric, sin bento. Si el usuario quiere agregados ya tiene Overview/Spending/Trends.
3. **Honestidad de freshness.** Badge `Última sincronización: hace 47 min` permanente arriba a la derecha. >3h amarillo, >12h rojo. Si el job falla la UI no miente.
4. **Read-only.** El menú es de evidencia, no de acción. Cero botones que parean/borren/cambien tags. Las correcciones se hacen donde corresponde: Azure Portal (link directo en el panel), Tag Quality (link al contrato).
5. **Multi-tenant ready desde V1.** Tag canónico viene de `DEFAULT_TAG_KEY_CANONICAL` (lib/config/tags.ts). Cero hardcoded TI724 en código del feature.

---

## Alcance estricto V1

### Incluido

- Sync diario cada 2h de Resource Graph → Postgres
- Tabla nueva `azure_inventory` (Postgres, migración 0008)
- Página `/inventario` con tabla densa de 14 columnas + filter bar + side panel de drill-down
- 5 filtros rápidos (chips): sin tags, apagado pagando, +1 año, nuevos del mes, top 10 caros
- 2 dropdowns: subscription, service category
- Búsqueda incremental por nombre/RG/ResourceId
- Selector de columnas opt-in (preferencia en localStorage)
- Export CSV de la vista filtrada
- Side panel de drill-down con: properties full, tags object, gráfico costo diario 90 días, charges recientes, link a Azure Portal, link a Tag Quality
- Soft-delete con badge "eliminado" + retención de TCO

### Out of scope V1

- Snapshots históricos / time-series de estado de recursos
- Drill-down de dependencias (V2)
- Proyección TCO anualizado + unit economics por aplicación (V3)
- Acciones sobre recursos (start/stop/delete/tag-edit)
- Alertas o notificaciones
- Real-time refresh (2h es el SLA hard cap)
- Página separada `/inventario/[id]` — el side panel cubre el caso

---

## Decisiones de diseño cerradas

| Tema                     | Decisión                                                                                                                                                                                                                                                                                                                                   |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Fuente principal**     | Azure Resource Graph KQL. FOCUS no trae creationTime ni estado en vivo.                                                                                                                                                                                                                                                                    |
| **Sync**                 | Container Apps Job en `rg-finaiops-prod`, cron cada 2h (`0 */2 * * *`), Managed Identity, UPSERT por resource_id, sin snapshots históricos.                                                                                                                                                                                                |
| **Costo en runtime**     | LEFT JOIN ad-hoc con `silver_focus_cost` desde la UI (server component). RG NO se mete con costo.                                                                                                                                                                                                                                          |
| **Auth para RG**         | **Managed Identity** system-assigned del Container Apps Job con role assignment `Reader` sobre Management Group `TI724` (cubre las 7 subs). Sin secret rotation, sin leak de creds en logs. Patrón consistente con MI ya en uso por la app web para blob storage.                                                                          |
| **Tabla Postgres**       | `azure_inventory` — clave primaria `resource_id`. Migración nueva 0008.                                                                                                                                                                                                                                                                    |
| **Recursos eliminados**  | Soft-delete con flag `still_exists=false` y `last_seen_at=<timestamp>`. Hard-delete tras 7 días sin reaparecer en RG Y 30 días sin charges en silver.                                                                                                                                                                                      |
| **Página**               | `/inventario` (route group `(dashboard)`).                                                                                                                                                                                                                                                                                                 |
| **Layout**               | Sidebar nueva entrada "Inventario" **sin icono** (decisión explícita del usuario — solo label). Item rendea con placeholder invisible para mantener alineación horizontal con los otros 6 items. Tabla densa 14 columnas con scroll horizontal. Side panel drill-down al click.                                                            |
| **Columnas default**     | Nombre, Tipo, Categoría, SKU, Subscription, RG, Región, Estado, Creado, Edad, $ MTD, $ Mes ant., $ TCO, App, Env.                                                                                                                                                                                                                          |
| **Service Category**     | Vienen de FOCUS `ServiceCategory` (silver) por JOIN. Para recursos sin charges: "—". También dropdown filter arriba.                                                                                                                                                                                                                       |
| **App, Env**             | Tags `Application_Service` y `Environment` (canónicos TI724). Configurables vía `DEFAULT_TAG_KEY_CANONICAL`.                                                                                                                                                                                                                               |
| **Edad**                 | Días desde `properties.creationTime` (RG). NULL → "desconocida" en muted.                                                                                                                                                                                                                                                                  |
| **Estado**               | Power state para VMs y App Service (`running`/`stopped`/`deallocated`). ProvisioningState para el resto (`Succeeded`/`Failed`/`Ready`). "—" si no aplica.                                                                                                                                                                                  |
| **TCO**                  | `SUM(EffectiveCost)` en silver para ese `ResourceId` desde `MIN(charge_period_start)`. Para eliminados muestra el TCO completo histórico (no se borra).                                                                                                                                                                                    |
| **Filter chips V1**      | 1) Sin tags canónicos. 2) Apagado pagando. 3) +1 año. 4) Nuevos este mes. 5) Top 10 más caros.                                                                                                                                                                                                                                             |
| **Drill-down**           | Side panel derecho ~50% del viewport. Navegación entre filas con flechas ↑↓. ESC o click fuera para cerrar.                                                                                                                                                                                                                                |
| **Drill-down contenido** | Header con nombre + estado + edad + $ TCO + $/día. Tags object completo. Properties JSON colapsable. Gráfico costo diario últimos 90 días (Recharts, line chart, paleta brand). Tabla charges recientes (últimos 30 días). Botón "Abrir en Azure Portal" (link). Botón "Editar tags en Tag Quality" (link a `/tag-quality/contract/edit`). |
| **Export CSV**           | Cliente-side. Exporta la vista filtrada actual con todas las columnas, no solo las visibles.                                                                                                                                                                                                                                               |
| **Búsqueda**             | Client-side incremental sobre Nombre/RG/ResourceId. No roundtrip.                                                                                                                                                                                                                                                                          |
| **Paginación**           | 50 filas por página. Total + chip de página actual abajo.                                                                                                                                                                                                                                                                                  |
| **Idioma**               | "Inventario", "Buscar", "Categoría", "Subscription" en español. "Resource Group" / "RG" en inglés. Términos FOCUS sin traducir.                                                                                                                                                                                                            |
| **Currency**             | `Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })` — patrón existente.                                                                                                                                                                                                                                                   |
| **Freshness badge**      | `Última sincronización: hace Xh` siempre visible. >3h color amarillo. >12h color rojo. Tooltip con timestamp exacto.                                                                                                                                                                                                                       |

---

## Arquitectura

### Flujo end-to-end

```
[Azure Resource Graph]  → query KQL masiva sobre 7 subs
        ↓
[Container Apps Job]    → cron cada 2h, Managed Identity
        ↓
[Postgres azure_inventory] → UPSERT por resource_id, soft-delete flag
        ↓
[Next.js /inventario page] → server component fetch + JOIN ad-hoc con silver_focus_cost
        ↓
[UI: tabla + filtros + side panel]
```

### Tabla `azure_inventory` (Postgres)

```sql
-- migración 0008
CREATE TABLE azure_inventory (
  resource_id          text PRIMARY KEY,           -- ARM resource ID
  tenant_id            text NOT NULL DEFAULT 'TI724',
  name                 text NOT NULL,
  type                 text NOT NULL,              -- microsoft.compute/virtualmachines
  type_friendly        text,                       -- "VM" (mapeo de type a label corto, en lib/config/azure-types.ts)
  sku                  text,
  subscription_id      text NOT NULL,
  subscription_name    text NOT NULL,
  resource_group       text NOT NULL,
  location             text,
  power_state          text,                       -- running/stopped/deallocated (VMs/AppService)
  provisioning_state   text,                       -- Succeeded/Failed/Ready (otros tipos)
  created_at           timestamptz,                -- properties.creationTime de RG
  tags                 jsonb DEFAULT '{}',         -- objeto completo de tags
  properties_blob      jsonb,                      -- properties full para drill-down (lazy fetched, opcional V1)
  still_exists         boolean NOT NULL DEFAULT true,
  first_seen_at        timestamptz NOT NULL DEFAULT now(),
  last_seen_at         timestamptz NOT NULL DEFAULT now(),
  last_synced_at       timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_azure_inventory_tenant ON azure_inventory(tenant_id);
CREATE INDEX idx_azure_inventory_sub ON azure_inventory(subscription_id);
CREATE INDEX idx_azure_inventory_type ON azure_inventory(type);
CREATE INDEX idx_azure_inventory_exists ON azure_inventory(still_exists);
CREATE INDEX idx_azure_inventory_created ON azure_inventory(created_at);
```

### Query KQL para Resource Graph

```kql
resources
| project
    resource_id = id,
    name = name,
    type = type,
    sku = tostring(sku.name),
    subscription_id = subscriptionId,
    resource_group = resourceGroup,
    location = location,
    power_state = tostring(properties.extended.instanceView.powerState.displayStatus),
    provisioning_state = tostring(properties.provisioningState),
    created_at = todatetime(properties.timeCreated),
    tags = tags
| order by created_at desc
```

KQL paginación: `$skip` + `$top=1000` iterando hasta agotar resultados. SP `sp_inventory_reader` (o Managed Identity del Job) necesita `Reader` sobre Management Group `TI724` para cubrir las 7 subs.

### Container Apps Job

Bicep nuevo en `infra/inventory-sync-job.bicep` (no en deploy.yml). Definición mínima:

- `resource Microsoft.App/jobs@2024-03-01`
- `triggerType: 'Schedule'`, cron expression `0 */2 * * *`
- `parallelism: 1`, `replicaCompletionCount: 1`, `replicaTimeout: 600`
- `managedIdentities.systemAssigned: true`
- Container image: nueva, build separado del web (`Dockerfile.inventory-sync` en `apps/inventory-sync/`)
- Env vars desde KV: `POSTGRES_CONNECTION_STRING` (referenciado, no inline)
- Logs en Log Analytics workspace existente (`finaiops-law`)

El código del Job es un script tsx tipo `apps/inventory-sync/src/main.ts`:

1. Get token vía Managed Identity para Resource Graph API
2. Paginar query KQL
3. UPSERT cada página en batch (drizzle `onConflictDoUpdate`)
4. Después de la última página: `UPDATE azure_inventory SET still_exists=false WHERE last_synced_at < $batchStartTime AND tenant_id='TI724'`
5. Log `{ synced_count, deleted_count, duration_ms }`
6. Hard-delete cleanup (separado o al final): `DELETE WHERE still_exists=false AND last_seen_at < NOW() - INTERVAL '7 days' AND resource_id NOT IN (SELECT DISTINCT ResourceId FROM silver WHERE ChargePeriodStart > NOW() - INTERVAL '30 days')` (esto último consulta a Fabric, no Postgres — ver implementación).

### JOIN con silver para costo (runtime)

En el server component de `/inventario`:

```typescript
// pseudocode
const inventoryRows = await db
  .select()
  .from(azureInventory)
  .where(eq(azureInventory.tenantId, tenantId));
const resourceIds = inventoryRows.map((r) => r.resourceId);

const costRows = await fabricQuery(`
  SELECT
    ResourceId,
    ServiceCategory,
    SUM(CASE WHEN ChargePeriodStart >= DATEFROMPARTS(YEAR(CURRENT_TIMESTAMP), MONTH(CURRENT_TIMESTAMP), 1) THEN EffectiveCost ELSE 0 END) AS mtd_cost,
    SUM(CASE WHEN ChargePeriodStart >= DATEADD(MONTH, -1, DATEFROMPARTS(YEAR(CURRENT_TIMESTAMP), MONTH(CURRENT_TIMESTAMP), 1))
           AND ChargePeriodStart < DATEFROMPARTS(YEAR(CURRENT_TIMESTAMP), MONTH(CURRENT_TIMESTAMP), 1)
         THEN EffectiveCost ELSE 0 END) AS prev_month_cost,
    SUM(EffectiveCost) AS tco_cost
  FROM silver_focus_cost
  WHERE ResourceId IN (${batchedIds})
  GROUP BY ResourceId, ServiceCategory
`);

const merged = inventoryRows.map((inv) => ({
  ...inv,
  serviceCategory: costRows.find((c) => c.ResourceId === inv.resourceId)?.ServiceCategory ?? null,
  mtdCost: costRows.find((c) => c.ResourceId === inv.resourceId)?.mtd_cost ?? 0,
  // etc
}));
```

Batch size: max 1000 IDs por query (Fabric tiene límite de parámetros). Iterar si hay más.

**Nota de complejidad**: 1000-3000 resources × 4 ID-resolved queries puede ser caro en cada page-load. Alternativa: materializar una vista `azure_inventory_with_cost` que Fabric refresque junto al pipeline FOCUS — pero eso es **trabajo adicional fuera del scope de V1**. Para V1 medir performance; si la query toma >2s, agregar caché de 10 min server-side antes de optimizar.

---

## UI

### Page layout (`/inventario`)

```
┌─────────────────────────────────────────────────────────────────────┐
│  Inventario                       Última sincronización: hace 47 min │
│                                                  · 1,247 recursos    │
├─────────────────────────────────────────────────────────────────────┤
│  [Todas las subscriptions ▼] [Todas las categorías ▼]               │
│  [Buscar...] [Columnas] [Exportar CSV]                              │
├─────────────────────────────────────────────────────────────────────┤
│  [Todos · 1247] [Sin tags · 312] [Apagado pagando · 7]              │
│  [Más de 1 año · 89] [Nuevos este mes · 24] [Top 10 más caros]      │
├─────────────────────────────────────────────────────────────────────┤
│  TABLA densa 14 columnas (scroll horizontal en pantallas <1400px)   │
│  ───                                                                 │
│  Mostrando 50 de 1,247    ←  1 2 3 ... 25  →                        │
└─────────────────────────────────────────────────────────────────────┘
```

### Componentes nuevos

- `apps/web/src/app/(dashboard)/inventario/page.tsx` — server component que fetcha + JOIN
- `apps/web/src/app/(dashboard)/inventario/inventory-table.tsx` — client component (tabla + chips + drill-down state)
- `apps/web/src/app/(dashboard)/inventario/inventory-drill-down.tsx` — side panel
- `apps/web/src/app/(dashboard)/inventario/freshness-badge.tsx` — badge de última sync
- `apps/web/src/lib/inventory/queries.ts` — funciones server-side
- `apps/web/src/lib/inventory/filters.ts` — lógica de los 5 chips (predicados)
- `apps/web/src/lib/inventory/types.ts` — `InventoryRow`, `InventoryFilter`
- `apps/web/src/components/layout/sidebar.tsx` — agregar entry "Inventario" SIN icono (label-only, con spacer invisible para mantener alineación con los otros items)

### Drill-down (side panel)

Layout del panel cuando se clickea una fila:

```
┌────────────────────────────────────────────┐
│  vm-ai-prod-01                          ✕  │
│  ─────────────────────────────────────────  │
│  Edad 412 días · Estado running             │
│  $ TCO $11,347 · $ MTD $847 · $/día $27.5   │
│  ─────────────────────────────────────────  │
│  TAGS                                       │
│    Application_Service: ai-core             │
│    Environment: prod                        │
│    Owner: data-team                         │
│    CostCenter: 1004                         │
│                          [Editar en Tag Q.] │
│  ─────────────────────────────────────────  │
│  COSTO DIARIO (90 días)                     │
│    [Recharts line chart, chart-1 color]     │
│  ─────────────────────────────────────────  │
│  CHARGES RECIENTES (últimos 30 días)        │
│    [Tabla compacta]                         │
│  ─────────────────────────────────────────  │
│  PROPERTIES                          [+]    │
│    [JSON colapsable]                        │
│  ─────────────────────────────────────────  │
│  [Abrir en Azure Portal ↗]                  │
└────────────────────────────────────────────┘
```

Navegación entre filas: flechas ↑/↓ del teclado. ESC cierra. Click fuera del panel cierra. URL params: `?selected=<resource_id>` para deep-link.

### Filter chips: lógica de predicados

| Chip               | Predicado                                                           |
| ------------------ | ------------------------------------------------------------------- |
| Sin tags canónicos | `!tags[Application_Service] OR !tags[Environment]`                  |
| Apagado pagando    | `(power_state IN ('stopped','deallocated')) AND mtd_cost > 0`       |
| Más de 1 año       | `(now - created_at) > 365 days AND still_exists = true`             |
| Nuevos este mes    | `created_at >= start_of_current_month`                              |
| Top 10 más caros   | `mtd_cost ORDER BY DESC LIMIT 10` (especial — overrides paginación) |

Múltiples chips → AND lógico. "Todos" → reset.

### Brand checklist (verificar pre-merge)

Contra `DESIGN.md`:

- [x] WCAG AA contrast en light y dark
- [x] Cero shadows decorativas (separación con hairlines + escalera tonal)
- [x] Cero emojis funcionales — palabras y badges en Verde/Rojo Universal
- [x] Roboto Mono solo en cifras + IDs (Nombre, SKU, RG, fechas, dinero)
- [x] Headers tabla uppercase tracking 0.05em font-weight 500 (data-table pattern)
- [x] Verde/Rojo Universal en estados, brand palette reservado para charts
- [x] Strings españoles para chrome + términos Azure en inglés sin traducir
- [x] No hero-metric bento (página arranca con tabla directa)
- [x] No cards anidadas
- [x] No side-stripe accent > 1px
- [x] Multi-tenant ready (tag canónico desde config, tenant_id en tabla)

---

## Edge cases

| Caso                                                         | Comportamiento                                                                                                                                                                      |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sync falla (RG down, SP token expirado, network timeout)     | UI sigue con última snapshot. Badge freshness pasa a amarillo (>3h) o rojo (>12h). Job loggea + reintenta siguiente tick. Sin paging.                                               |
| RG trae recurso pero `creationTime` viene `null`             | Columna "Creado" muestra "—", "Edad" muestra "desconocida" en muted. No filtra.                                                                                                     |
| Recurso en silver con cost pero NO en RG                     | Marcado `still_exists=false` tras el sync. UI lo muestra gris+tachado+badge "eliminado". TCO retenido. Hard-delete tras 7d sin reaparecer Y 30d sin charges.                        |
| Recurso en RG con $ MTD = 0                                  | Se muestra con $0. No filtra. Chip "Sin costo" (V2, no V1) lo filtraría explícitamente.                                                                                             |
| Tag `Application_Service` o `Environment` ausentes           | App/Env muestran "— sin tag" en Rojo Universal. Link al Tag Quality desde drill-down.                                                                                               |
| Tag canónico per-tenant                                      | `DEFAULT_TAG_KEY_CANONICAL` desde `apps/web/src/lib/config/tags.ts`. Cero hardcoded en código del feature.                                                                          |
| KQL paginación                                               | `$skip + $top=1000`. Job itera hasta agotar.                                                                                                                                        |
| KQL throttling                                               | Resource Graph tiene límite de 15 req/30s por tenant. Con 1 query masiva + paginación de ~3 páginas por sync, nunca se rompe. Si en multi-tenant pega, agregar backoff exponencial. |
| Numeric formatting                                           | `Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })`. Patrón existente.                                                                                             |
| Resource Graph y silver no agree (diff de subscription_name) | RG wins para inventario, silver wins para costo. Por construcción no overlapping.                                                                                                   |
| Recursos con $ TCO < $0.01                                   | Mostrar `$0.00` (no `$ε`).                                                                                                                                                          |
| Página vacía después de filtros                              | Empty state: "Sin resultados con los filtros actuales. [Limpiar filtros]".                                                                                                          |

---

## Testing

- **Unit** del módulo de sync: mock RG response (fixture JSON), assert UPSERT correcto, assert soft-delete cuando recurso ausente, assert hard-delete tras N días.
- **Unit** de filters.ts: cada predicado de chip con casos positivos y negativos.
- **Unit** de queries.ts: JOIN ad-hoc con fixture de silver (Fabric mock).
- **Integration** del Container Apps Job: corrida contra una sub mínima de PRUEBAS con creds de test, verificar filas escritas.
- **E2E** UI: smoke test que carga la página con `USE_FAKE_DATA=true`, click en chip "Sin tags", verificar filtrado, click en fila, verificar side panel.
- **Manual smoke pre-deploy**: USE_FAKE_DATA=true con fixture de inventario, validar UI light+dark, validar overflow horizontal, validar drill-down, validar export CSV antes de push (memoria `feedback_ui_rollback_workflow`).
- **Pre-merge brand checklist** (arriba) firmado.

---

## Roadmap V2 y V3 (out of scope para esta sesión, anotado para continuidad)

**V2 — Drilldown de dependencias.** Resource Graph también expone relaciones (managedBy, properties.networkInterfaces, properties.virtualMachine, etc.). Una query adicional o un segundo job recolecta esto. Side panel agrega sección "Conectado con" con lista jerárquica (este recurso depende de X; es usado por A, B, C). Visualización alternativa: mini-grafo con vis.js o reactflow, decisión post brainstorming V2.

**V3 — TCO proyectado + unit economics.** Sobre el TCO histórico, agregar `$/día = TCO / edad_dias` y `$/año = $/día × 365`. Tabla agregada por `Application_Service` para vista de unit cost: cuánto cuesta cada aplicación en términos de recurso (cantidad de VMs, cantidad de discos, costo total, costo proyectado anualizado). Esto cierra la tesis comercial de unit economics a granularidad recurso.

Ambas evoluciones suman sobre la misma fundación de datos sin reescribir lo que V1 entrega.

---

## Migración y deploy

1. Migración 0008 (`CREATE TABLE azure_inventory`) corrida contra prod Postgres siguiendo el workaround tsx + pg.Client del feedback memory (drizzle-kit migrate tiene silent fail conocido).
2. Managed Identity system-assigned del Container Apps Job con role assignment `Reader` sobre Management Group `TI724`. Asignación vía `az role assignment create` después del primer `az containerapp job create`.
3. Bicep `inventory-sync-job.bicep` aplicado contra `rg-finaiops-prod`. Primera corrida manual para verificar populate inicial.
4. Web build con la página `/inventario` nueva y entry sidebar.
5. Post-deploy: verificar que tras un tick (≤2h) la tabla `azure_inventory` se llene, que la página cargue con datos reales, que el badge freshness muestre la sync.
6. Patrón de deploy: branch + validate (typecheck + lint + tests + build Next 16) + merge directo a main (memoria `feedback_branch_validate_merge_directo`).

---

## Riesgos identificados

| Riesgo                                           | Mitigación                                                                                                                                                                      |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| JOIN ad-hoc con silver es lento en page-load     | Medir en pruebas. Si >2s, agregar caché server-side de 10 min antes de optimizar (no materializar vista en Fabric en V1).                                                       |
| SP / Managed Identity sin permisos correctos     | Validar con `az graph query` desde local con creds del SP antes de meter el Job.                                                                                                |
| Resource Graph paginación rompe en >10K recursos | TI724 tiene <3K — no crítico hoy. Para multi-tenant Fase 1: testear con tenant grande.                                                                                          |
| Costo de Container Apps Job                      | Para 12 corridas/día de ~1 min cada una: <$1/mes. No es preocupación.                                                                                                           |
| El cliente espera "real-time" y ve datos viejos  | Badge freshness es la mitigación. Real-time queda explícito como out-of-scope V1 (ver "Alcance estricto"). Si surge como demanda fuerte, V1.5 separada — no por urgencia en V1. |

---

**Fin del spec.**
