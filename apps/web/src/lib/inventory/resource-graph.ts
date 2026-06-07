/**
 * Constantes y tipos para el Container Apps Job que sincroniza
 * Azure Resource Graph → Postgres `azure_inventory`.
 *
 * Este archivo NO ejecuta nada — solo declara la query KQL, el endpoint y
 * el tipo del row que el Job parsea. El fetch real vive en
 * `apps/inventory-sync/` (fuera del web app, ver spec §Container Apps Job).
 *
 * Por qué Resource Graph y no FOCUS: FOCUS es spec de billing — trae costo
 * pero NO trae `creationTime` ni `powerState` en vivo. RG es la única
 * fuente confiable para fecha de creación, estado en vivo y existencia
 * actual de un recurso.
 */

/**
 * Query KQL que se ejecuta contra Azure Resource Graph en cada tick del Job.
 *
 * Devuelve una fila por recurso a través de todas las subs accesibles por
 * la Managed Identity del Job (Reader sobre el Management Group). Ordenada
 * por `created_at desc` para que la primera página traiga los más nuevos,
 * útil cuando alguien debuggea con `$top` chico.
 *
 * Campos:
 * - `resource_id`: ARM resource ID, usado como PK en Postgres.
 * - `name`, `type`: identifiers básicos.
 * - `sku`: SKU name del recurso si aplica (VMs, Storage, etc.).
 * - `subscription_id`, `resource_group`, `location`: contexto ARM.
 * - `power_state`: `properties.extended.instanceView.powerState.displayStatus`,
 *   poblado para VMs y App Service. `null` para tipos sin power state.
 * - `provisioning_state`: `properties.provisioningState`, fallback de
 *   estado para tipos que no tienen power state (Storage, NIC, etc.).
 * - `created_at`: `properties.timeCreated`. `null` ocasionalmente — algunos
 *   tipos Azure no lo exponen.
 * - `tags`: objeto completo de tags del recurso.
 * - `properties_blob`: el `properties` entero, para drill-down del side
 *   panel (V1 opcional, V2/V3 lo usan más).
 */
export const RESOURCE_GRAPH_KQL = `resources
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
    tags = tags,
    properties_blob = properties
| order by created_at desc`;

/**
 * Tamaño de página para iterar la query KQL.
 *
 * Resource Graph permite hasta 1000 rows por request. El Job pagina con
 * `$skip` + `$top=1000` hasta agotar. Para TI724 (~3K recursos) son ~3
 * páginas por tick.
 */
export const RESOURCE_GRAPH_PAGE_SIZE = 1000;

/**
 * Endpoint REST de Azure Resource Graph (versión estable).
 *
 * El Job hace POST con `Authorization: Bearer <MI token>` y body
 * `{ query: RESOURCE_GRAPH_KQL, options: { '$top': 1000, '$skip': N } }`.
 *
 * Multi-tenant: el endpoint es global, NO tenant-specific. El scope se
 * controla por el token (qué subs ve la MI). Si en el futuro hace falta
 * scope explícito, el body soporta `subscriptions: [...]`.
 */
export const RESOURCE_GRAPH_ENDPOINT =
  'https://management.azure.com/providers/Microsoft.ResourceGraph/resources?api-version=2022-10-01';

/**
 * Forma cruda de cada fila que devuelve la query KQL declarada arriba.
 *
 * Los campos `null`-able reflejan la realidad de RG: `created_at` puede
 * faltar, los power/provisioning states también. `tags` y `properties_blob`
 * son objetos crudos — el Job los persiste tal cual como `jsonb`.
 */
export interface ResourceGraphRow {
  resource_id: string;
  name: string;
  type: string;
  sku: string | null;
  subscription_id: string;
  resource_group: string;
  location: string | null;
  power_state: string | null;
  provisioning_state: string | null;
  created_at: string | null;
  tags: Record<string, string>;
  properties_blob: Record<string, unknown> | null;
}
