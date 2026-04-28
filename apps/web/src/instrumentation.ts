export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  // Skip secret preloading at build time (no Key Vault access)
  if (process.env.NEXT_PHASE === 'phase-production-build') return;
  if (!process.env.KV_FINAIOPS_URI && !process.env.KV_FABRIC_URI) {
    // Likely a local dev session without Azure auth — let the app boot;
    // any request that needs secrets will fail loudly.
    return;
  }
  try {
    const { loadSecrets } = await import('./lib/secrets');
    await loadSecrets();
    console.log('[boot] secrets loaded');
  } catch (e) {
    console.error('[boot] failed to load secrets', e);
    process.exit(1);
  }
}
