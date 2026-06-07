/**
 * Mapeo Azure resource type → label corto para tablas densas.
 *
 * Resource Graph devuelve types completos como `microsoft.compute/virtualmachines`.
 * En tablas con 14 columnas + scroll horizontal, los labels largos rompen
 * legibilidad — usamos abreviaturas estables ("VM", "AKS", "ACR") que el FinOps
 * lead ya reconoce.
 *
 * Las keys del map se normalizan a lowercase para tolerar variaciones de
 * casing entre el spec ARM y lo que devuelve RG (raro pero observado).
 *
 * Default fallback: extrae la última parte del path tras `/` y capitaliza la
 * primera letra. Mejor que mostrar el namespace completo cuando un tipo
 * Azure nuevo no está en el map todavía.
 */
export const AZURE_TYPE_LABELS: Record<string, string> = {
  // Compute
  'microsoft.compute/virtualmachines': 'VM',
  'microsoft.compute/disks': 'Disk',
  'microsoft.compute/availabilitysets': 'AV Set',
  'microsoft.compute/virtualmachinescalesets': 'VMSS',

  // Network
  'microsoft.network/virtualnetworks': 'VNet',
  'microsoft.network/networkinterfaces': 'NIC',
  'microsoft.network/networksecuritygroups': 'NSG',
  'microsoft.network/publicipaddresses': 'Public IP',
  'microsoft.network/loadbalancers': 'Load Balancer',
  'microsoft.network/applicationgateways': 'App Gateway',

  // Storage / Data
  'microsoft.storage/storageaccounts': 'Storage',
  'microsoft.dbforpostgresql/flexibleservers': 'Postgres',
  'microsoft.dbformysql/flexibleservers': 'MySQL',
  'microsoft.sql/servers': 'SQL Server',
  'microsoft.documentdb/databaseaccounts': 'Cosmos DB',
  'microsoft.cache/redis': 'Redis',

  // Web / App
  'microsoft.web/sites': 'App Service',
  'microsoft.web/serverfarms': 'App Plan',

  // Containers
  'microsoft.containerservice/managedclusters': 'AKS',
  'microsoft.app/containerapps': 'Container App',
  'microsoft.app/jobs': 'Container Job',
  'microsoft.app/managedenvironments': 'Container Env',
  'microsoft.containerregistry/registries': 'ACR',

  // Identity / Secrets / AI
  'microsoft.keyvault/vaults': 'Key Vault',
  'microsoft.cognitiveservices/accounts': 'Cognitive',

  // Observability
  'microsoft.operationalinsights/workspaces': 'Log Analytics',
  'microsoft.insights/components': 'App Insights',
};

/**
 * Devuelve un label corto para un Azure resource type.
 *
 * Si el type está en el catálogo conocido (case-insensitive), devuelve el
 * label curado. Si no, hace un fallback: toma la última parte tras `/`,
 * capitaliza la primera letra. Ejemplo: un type desconocido como
 * `microsoft.foo/bars` → `"Bars"`.
 *
 * Para input vacío/`null` ya tipado como `string`, devuelve el input tal
 * cual — el caller decide cómo presentar.
 */
export function getFriendlyType(type: string): string {
  if (!type) return type;
  const key = type.toLowerCase();
  const known = AZURE_TYPE_LABELS[key];
  if (known) return known;
  const tail = key.split('/').pop() ?? key;
  return tail.charAt(0).toUpperCase() + tail.slice(1);
}
