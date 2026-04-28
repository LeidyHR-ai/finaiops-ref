import { getDb } from '@/lib/postgres/client';
import { dashboards } from '@/lib/postgres/schema';
import { eq, or, isNull } from 'drizzle-orm';
import type { ToolDefinition } from './types';

export const listDashboardsTool: ToolDefinition = {
  name: 'list_dashboards',
  description: "List the user's dashboards (system + their own).",
  input_schema: { type: 'object', properties: {}, required: [] },
  async handler(_input, ctx) {
    try {
      const db = await getDb();
      const rows = await db
        .select({
          id: dashboards.id,
          name: dashboards.name,
          slug: dashboards.slug,
          is_system: dashboards.isSystem,
        })
        .from(dashboards)
        .where(or(eq(dashboards.ownerId, ctx.userId), isNull(dashboards.ownerId)));
      return { dashboards: rows };
    } catch (e) {
      return { error: `Could not list dashboards: ${(e as Error).message}` };
    }
  },
};
