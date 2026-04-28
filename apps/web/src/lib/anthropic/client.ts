import Anthropic from '@anthropic-ai/sdk';
import { loadSecrets } from '../secrets';

let client: Anthropic | null = null;

export async function getAnthropicClient(): Promise<Anthropic> {
  if (client) return client;
  const secrets = await loadSecrets();
  client = new Anthropic({ apiKey: secrets.anthropic });
  return client;
}

export const MODELS = {
  default: 'claude-sonnet-4-6' as const,
  deep: 'claude-opus-4-7' as const,
};
