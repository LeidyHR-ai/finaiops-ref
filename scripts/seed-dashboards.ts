/**
 * Seeds the 5 prefab dashboards into Postgres. Idempotent: safe to re-run.
 * Run: DATABASE_URL=postgres://... pnpm --filter web exec tsx ../../scripts/seed-dashboards.ts
 */
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { sql } from 'drizzle-orm';
import { dashboards } from '../apps/web/src/lib/postgres/schema';

const PREFAB = [
  {
    slug: 'overview',
    name: 'Overview',
    description: 'Vista ejecutiva del mes en curso',
  },
  {
    slug: 'trends',
    name: 'Cost Trends',
    description: 'Tendencias de gasto con drill-down por dimensión',
  },
  {
    slug: 'anomalies',
    name: 'Anomalies',
    description: 'Outliers detectados (z-score) en gasto diario',
  },
  {
    slug: 'tag-quality',
    name: 'Tag Quality',
    description: 'Cobertura, consistencia y gobernanza de tags',
  },
  {
    slug: 'spending',
    name: 'Spending by App / Team',
    description: 'Asignación por valor de tag (Application, Environment)',
  },
];

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('DATABASE_URL is required');
    process.exit(1);
  }
  const pool = new Pool({ connectionString: url });
  const db = drizzle(pool);

  for (const d of PREFAB) {
    await db
      .insert(dashboards)
      .values({
        ownerId: null,
        name: d.name,
        description: d.description,
        slug: d.slug,
        isSystem: true,
        isPinned: true,
        defaultFilters: {},
        layout: {},
      })
      .onConflictDoNothing();
    console.log(`seed: ${d.slug} ok`);
  }

  // Optional: confirm count
  const count = await db.execute(sql`SELECT COUNT(*) AS n FROM dashboards WHERE is_system = true`);
  console.log('total system dashboards:', count.rows);

  await pool.end();
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
