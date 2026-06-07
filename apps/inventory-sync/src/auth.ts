import { DefaultAzureCredential } from '@azure/identity';

let cachedCredential: DefaultAzureCredential | null = null;

/**
 * Singleton DefaultAzureCredential. Resolves managed identity in Azure
 * (Container Apps Job with SystemAssigned identity) and falls back to
 * Azure CLI / env vars for local development.
 */
export function getCredential(): DefaultAzureCredential {
  if (cachedCredential) return cachedCredential;
  cachedCredential = new DefaultAzureCredential();
  return cachedCredential;
}

/**
 * Acquire a bearer token for the Azure Resource Manager plane.
 * Returns the raw token string (suitable for Authorization: Bearer ...).
 */
export async function getMgmtToken(credential: DefaultAzureCredential): Promise<string> {
  const tokenResponse = await credential.getToken('https://management.azure.com/.default');
  if (!tokenResponse || !tokenResponse.token) {
    throw new Error('Failed to acquire management.azure.com token');
  }
  return tokenResponse.token;
}
