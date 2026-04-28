import { runFocusQueryTool } from './run-focus-query';
import { runAppQueryTool } from './run-app-query';
import { proposeChartTool } from './propose-chart';
import { listDashboardsTool } from './list-dashboards';
import type { ToolDefinition } from './types';

export const TOOLS: ToolDefinition[] = [
  runFocusQueryTool,
  runAppQueryTool,
  proposeChartTool,
  listDashboardsTool,
];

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
