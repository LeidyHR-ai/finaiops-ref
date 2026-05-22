/**
 * Decides whether to read from the live Fabric SQL endpoint or local fixtures.
 * USE_FAKE_DATA=true forces fixtures (useful for local dev without secrets).
 *
 * Defense-in-depth: fake mode in production is a data correctness bug —
 * customers would see fixtures instead of their real Azure spend. If anyone
 * accidentally sets USE_FAKE_DATA=true when NODE_ENV=production, throw
 * immediately so the next request fails visibly with a clear error,
 * instead of silently serving fake numbers. Audit 2026-05-21 (graphify)
 * flagged this proximity as a high-priority risk; the env var is `false`
 * in prod today but nothing prevents an accidental flip.
 */
export function isFakeMode(): boolean {
  const flag = process.env.USE_FAKE_DATA === 'true';
  if (flag && process.env.NODE_ENV === 'production') {
    throw new Error(
      'USE_FAKE_DATA=true is forbidden when NODE_ENV=production. ' +
        'Fake data would be served to real customers. ' +
        'Unset USE_FAKE_DATA or correct NODE_ENV before booting.',
    );
  }
  return flag;
}
