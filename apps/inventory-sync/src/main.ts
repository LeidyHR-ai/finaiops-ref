import { getCredential, getMgmtToken } from './auth.js';
import { connect, loadPgConnString } from './postgres.js';
import { runSync } from './sync.js';

async function main(): Promise<void> {
  const t0 = Date.now();
  console.log(`[main] Starting inventory sync at ${new Date().toISOString()}`);

  const credential = getCredential();

  console.log('[main] loading Postgres connection string from Key Vault');
  const connString = await loadPgConnString(credential);

  console.log('[main] acquiring management.azure.com token');
  const mgmtToken = await getMgmtToken(credential);

  console.log('[main] connecting to Postgres');
  const pgClient = await connect(connString);

  try {
    const result = await runSync(pgClient, mgmtToken);
    const wallMs = Date.now() - t0;
    console.log(
      `[main] Done in ${wallMs}ms (sync ${result.durationMs}ms), ` +
        `fetched ${result.totalFetched}, upserted ${result.upserted}, ` +
        `soft-deleted ${result.softDeleted}`,
    );
  } finally {
    await pgClient.end().catch((err) => {
      console.error('[main] pg client end failed:', err);
    });
  }
}

main().catch((err) => {
  console.error('FATAL', err);
  process.exit(1);
});
