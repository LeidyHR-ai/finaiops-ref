import { DefaultAzureCredential } from '@azure/identity';
import { SecretClient } from '@azure/keyvault-secrets';

export interface FabricCredentials {
  clientId: string;
  clientSecret: string;
  tenantId: string;
  sqlEndpoint: string;
}

export interface Secrets {
  fabric: FabricCredentials;
  postgres: string;
  anthropic: string;
  nextAuth: { secret: string; azureClientSecret: string };
}

let cached: Secrets | null = null;

export async function loadSecrets(): Promise<Secrets> {
  if (cached) return cached;

  const finaiopsUri = process.env.KV_FINAIOPS_URI;
  const fabricUri = process.env.KV_FABRIC_URI;
  if (!finaiopsUri) throw new Error('KV_FINAIOPS_URI environment variable is required');
  if (!fabricUri) throw new Error('KV_FABRIC_URI environment variable is required');

  const credential = new DefaultAzureCredential();
  const finaiopsClient = new SecretClient(finaiopsUri, credential);
  const fabricClient = new SecretClient(fabricUri, credential);

  // When KV_FINAIOPS_URI === KV_FABRIC_URI we share a single vault (kv-kpi-platform,
  // a name kept from a discontinued sibling product). To avoid colliding with
  // secrets owned by other workloads sharing that vault we prefix FinAiOps-specific
  // secrets with `finaiops-`. The Anthropic key is intentionally shared (no prefix)
  // since it represents the same upstream API.
  const sharedVault = finaiopsUri === fabricUri;
  const prefix = sharedVault ? 'finaiops-' : '';
  const [fabricCreds, postgres, anthropic, nextSecret, azureSecret] = await Promise.all([
    fabricClient.getSecret('fabric-creds-test'),
    finaiopsClient.getSecret(`${prefix}postgres-connection-string`),
    finaiopsClient.getSecret('anthropic-api-key'),
    finaiopsClient.getSecret(`${prefix}nextauth-secret`),
    finaiopsClient.getSecret(`${prefix}azure-ad-client-secret`),
  ]);

  if (!fabricCreds.value) throw new Error('Secret fabric-creds-test is empty');
  const fabric = JSON.parse(fabricCreds.value) as FabricCredentials;

  cached = {
    fabric,
    postgres: postgres.value ?? '',
    anthropic: anthropic.value ?? '',
    nextAuth: {
      secret: nextSecret.value ?? '',
      azureClientSecret: azureSecret.value ?? '',
    },
  };
  return cached;
}

export function clearSecretCache() {
  cached = null;
}
