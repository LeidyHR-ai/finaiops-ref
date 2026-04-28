import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@azure/keyvault-secrets', () => {
  class MockSecretClient {
    private vaultUrl: string;
    constructor(vaultUrl: string) {
      this.vaultUrl = vaultUrl;
    }
    async getSecret(name: string) {
      if (name === 'fabric-creds-test') {
        return {
          value: JSON.stringify({
            clientId: 'mock-client-id',
            clientSecret: 'mock-client-secret',
            tenantId: 'mock-tenant',
            sqlEndpoint: 'mock.endpoint',
          }),
        };
      }
      return { value: `mock-${name}-from-${this.vaultUrl.split('/')[2]}` };
    }
  }
  return { SecretClient: MockSecretClient };
});
vi.mock('@azure/identity', () => ({
  DefaultAzureCredential: vi.fn(),
}));

describe('secrets loader', () => {
  beforeEach(() => vi.resetModules());

  it('loads all required secrets from two distinct vaults (no prefix)', async () => {
    process.env.KV_FINAIOPS_URI = 'https://kv-finaiops.vault.azure.net';
    process.env.KV_FABRIC_URI = 'https://kv-kpi-platform.vault.azure.net';
    const { loadSecrets } = await import('../../src/lib/secrets');
    const s = await loadSecrets();
    expect(s.fabric.clientId).toBe('mock-client-id');
    expect(s.fabric.sqlEndpoint).toBe('mock.endpoint');
    expect(s.postgres).toMatch(/postgres-connection-string/);
    expect(s.anthropic).toMatch(/anthropic-api-key/);
    expect(s.nextAuth.secret).toMatch(/nextauth-secret/);
    expect(s.nextAuth.azureClientSecret).toMatch(/azure-ad-client-secret/);
  });

  it('uses finaiops- prefix when both vault URIs are equal', async () => {
    const sharedUri = 'https://kv-kpi-platform.vault.azure.net';
    process.env.KV_FINAIOPS_URI = sharedUri;
    process.env.KV_FABRIC_URI = sharedUri;
    const { loadSecrets } = await import('../../src/lib/secrets');
    const s = await loadSecrets();
    expect(s.postgres).toMatch(/finaiops-postgres-connection-string/);
    expect(s.nextAuth.secret).toMatch(/finaiops-nextauth-secret/);
    expect(s.nextAuth.azureClientSecret).toMatch(/finaiops-azure-ad-client-secret/);
    // Anthropic still no prefix
    expect(s.anthropic).toMatch(/^mock-anthropic-api-key/);
  });

  it('throws if KV_FINAIOPS_URI is missing', async () => {
    delete process.env.KV_FINAIOPS_URI;
    process.env.KV_FABRIC_URI = 'https://kv-kpi-platform.vault.azure.net';
    const { loadSecrets } = await import('../../src/lib/secrets');
    await expect(loadSecrets()).rejects.toThrow(/KV_FINAIOPS_URI/);
  });

  it('throws if KV_FABRIC_URI is missing', async () => {
    process.env.KV_FINAIOPS_URI = 'https://kv-finaiops.vault.azure.net';
    delete process.env.KV_FABRIC_URI;
    const { loadSecrets } = await import('../../src/lib/secrets');
    await expect(loadSecrets()).rejects.toThrow(/KV_FABRIC_URI/);
  });
});
