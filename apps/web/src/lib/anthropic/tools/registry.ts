import { runFocusQueryTool } from './run-focus-query';
import { proposeChartTool } from './propose-chart';
import { listDashboardsTool } from './list-dashboards';
import type { ToolDefinition } from './types';

// run_app_query removida (2026-05-18) — el handler ejecutaba SELECT contra
// Postgres con whitelist de tablas pero SIN filtro por userId/ownership.
// Cualquier usuario autenticado podía inducir al modelo a leer users/
// conversations/messages/audit_log de otros usuarios. Si se reintroduce,
// debe ser via consultas predefinidas con ownership obligatorio (ctx.userId
// inyectado en cada query), no SQL raw.
export const TOOLS: ToolDefinition[] = [runFocusQueryTool, proposeChartTool, listDashboardsTool];

export const TOOLS_BY_NAME: Record<string, ToolDefinition> = Object.fromEntries(
  TOOLS.map((t) => [t.name, t]),
);

export function toolsToAnthropicFormat() {
  return TOOLS.map(({ name, description, input_schema }) => ({
    name,
    description,
    input_schema,
  }));
}
