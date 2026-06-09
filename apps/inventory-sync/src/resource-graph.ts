/**
 * Azure Resource Graph + Subscriptions API client.
 *
 * Uses the global fetch (Node 18+). Pagination follows the $skipToken pattern:
 * Resource Graph returns a $skipToken in the response body when more pages exist;
 * a null/undefined token signals the end of the result set.
 */

export interface RawResource {
  resource_id: string;
  name: string;
  type: string;
  sku: string | null;
  subscription_id: string;
  resource_group: string;
  location: string | null;
  power_state: string | null;
  provisioning_state: string | null;
  created_at: Date | null;
  tags: Record<string, unknown>;
  properties_blob: Record<string, unknown> | null;
}

/**
 * Construye el query KQL con filtro opcional por subscriptionId.
 *
 * **Por qué el filtro**: el SP del Job tiene rol Reader sobre el Tenant Root
 * Group, lo que le permite ver TODOS los recursos del tenant — incluyendo subs
 * que no están instrumentadas en el FOCUS pipeline (no exportan billing).
 * Esas subs aparecían en `/inventario` con $0 MTD/TCO porque silver no las
 * tiene — ruido sin valor para el FinOps lead.
 *
 * El filtro lee `INVENTORY_SUBSCRIPTIONS` (CSV de subscription IDs en formato
 * GUID, ej. `99583ee4-...,68f6b468-...`) desde env del Job. La fuente única de
 * verdad es `apps/web/src/lib/fabric/sub-account-map.ts` (las 7 subs con FOCUS
 * export); el deploy del Job recibe la lista al setear la env var con
 * `az containerapp job update`.
 *
 * Sin env var (o lista vacía), retorna el query SIN filtro — útil para
 * desarrollo local o si por alguna razón querés ingerir TODO el tenant.
 */
export function buildKqlQuery(subscriptionIds?: readonly string[]): string {
  const ids = (subscriptionIds ?? []).filter((s) => /^[a-fA-F0-9-]+$/.test(s));
  const filter =
    ids.length > 0 ? `| where subscriptionId in (${ids.map((id) => `'${id}'`).join(', ')})\n` : '';
  return `
resources
${filter}| project resource_id = id, name = name, type = type, sku = tostring(sku.name),
          subscription_id = subscriptionId, resource_group = resourceGroup,
          location = location,
          power_state = tostring(properties.extended.instanceView.powerState.displayStatus),
          provisioning_state = tostring(properties.provisioningState),
          created_at = todatetime(properties.timeCreated),
          tags = tags, properties_blob = properties
| order by created_at desc
`.trim();
}

/**
 * Parsea la env var INVENTORY_SUBSCRIPTIONS (CSV de GUIDs).
 * Devuelve array vacío si la env no está seteada.
 */
export function parseInventorySubscriptionsEnv(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/**
 * Query KQL canónico que el Job ejecuta. Construido al cargar el módulo a
 * partir de la env var. Si la env var cambia, hay que re-ejecutar el Job
 * (no hace falta rebuild de imagen).
 */
export const KQL_QUERY = buildKqlQuery(
  parseInventorySubscriptionsEnv(process.env.INVENTORY_SUBSCRIPTIONS),
);

const RESOURCE_GRAPH_URL =
  'https://management.azure.com/providers/Microsoft.ResourceGraph/resources?api-version=2024-04-01';

const SUBSCRIPTIONS_URL = 'https://management.azure.com/subscriptions?api-version=2022-12-01';

interface ResourceGraphResponse {
  data?: unknown[];
  $skipToken?: string | null;
  totalRecords?: number;
}

interface SubscriptionsResponse {
  value?: Array<{
    subscriptionId?: string;
    displayName?: string;
  }>;
}

function toDateOrNull(v: unknown): Date | null {
  if (v === null || v === undefined || v === '') return null;
  if (v instanceof Date) return isNaN(v.getTime()) ? null : v;
  if (typeof v === 'string' || typeof v === 'number') {
    const d = new Date(v);
    return isNaN(d.getTime()) ? null : d;
  }
  return null;
}

function toStringOrNull(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  if (typeof v === 'string') return v.length > 0 ? v : null;
  return String(v);
}

function normalizeRow(raw: Record<string, unknown>): RawResource {
  return {
    resource_id: String(raw.resource_id ?? ''),
    name: String(raw.name ?? ''),
    type: String(raw.type ?? ''),
    sku: toStringOrNull(raw.sku),
    subscription_id: String(raw.subscription_id ?? ''),
    resource_group: String(raw.resource_group ?? ''),
    location: toStringOrNull(raw.location),
    power_state: toStringOrNull(raw.power_state),
    provisioning_state: toStringOrNull(raw.provisioning_state),
    created_at: toDateOrNull(raw.created_at),
    tags: (raw.tags as Record<string, unknown> | null) ?? {},
    properties_blob: (raw.properties_blob as Record<string, unknown> | null) ?? null,
  };
}

/**
 * Fetches a single page of resources via Resource Graph.
 * @param token Bearer token for management.azure.com.
 * @param skipToken Opaque cursor from a prior response, or null for the first page.
 */
export async function fetchResourcesPage(
  token: string,
  skipToken: string | null,
): Promise<{ data: RawResource[]; skipToken: string | null }> {
  const body: Record<string, unknown> = {
    query: KQL_QUERY,
    options: {
      $top: 1000,
      ...(skipToken ? { $skipToken: skipToken } : {}),
    },
  };

  const res = await fetch(RESOURCE_GRAPH_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(
      `Resource Graph request failed: ${res.status} ${res.statusText} — ${text.slice(0, 500)}`,
    );
  }

  const json = (await res.json()) as ResourceGraphResponse;
  const raw = Array.isArray(json.data) ? json.data : [];
  const data = raw.map((r) => normalizeRow(r as Record<string, unknown>));
  const nextToken = json.$skipToken ?? null;
  return { data, skipToken: nextToken && nextToken.length > 0 ? nextToken : null };
}

/**
 * Paginates through all resources. Invokes onPage(pageIndex, batchSize, totalSoFar)
 * after each page (use it for progress logging).
 */
export async function fetchAllResources(
  token: string,
  onPage?: (pageIndex: number, batchSize: number, totalSoFar: number) => void,
): Promise<RawResource[]> {
  const all: RawResource[] = [];
  let skipToken: string | null = null;
  let pageIndex = 0;

  do {
    const page: { data: RawResource[]; skipToken: string | null } = await fetchResourcesPage(
      token,
      skipToken,
    );
    all.push(...page.data);
    if (onPage) onPage(pageIndex, page.data.length, all.length);
    skipToken = page.skipToken;
    pageIndex += 1;
  } while (skipToken);

  return all;
}

/**
 * Returns a Map<subscriptionId, displayName> for all subscriptions visible
 * to the calling identity. Used to enrich resource rows with subscription_name.
 */
export async function fetchSubscriptionMap(token: string): Promise<Map<string, string>> {
  const res = await fetch(SUBSCRIPTIONS_URL, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(
      `Subscriptions request failed: ${res.status} ${res.statusText} — ${text.slice(0, 500)}`,
    );
  }

  const json = (await res.json()) as SubscriptionsResponse;
  const map = new Map<string, string>();
  for (const sub of json.value ?? []) {
    if (sub.subscriptionId && sub.displayName) {
      map.set(sub.subscriptionId, sub.displayName);
    }
  }
  return map;
}
