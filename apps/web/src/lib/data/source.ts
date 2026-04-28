/**
 * Decides whether to read from the live Fabric SQL endpoint or local fixtures.
 * USE_FAKE_DATA=true forces fixtures (useful for local dev without secrets).
 */
export function isFakeMode(): boolean {
  return process.env.USE_FAKE_DATA === 'true';
}
