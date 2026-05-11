import { getDb } from '@/lib/postgres/client';
import { generatedCharts } from '@/lib/postgres/schema';
import type { ToolDefinition } from './types';

export const proposeChartTool: ToolDefinition = {
  name: 'propose_chart',
  description:
    'Render a previously fetched query result as a chart. Use after run_focus_query or run_app_query.',
  input_schema: {
    type: 'object',
    properties: {
      query_label: { type: 'string', description: 'Label of a prior query result' },
      chart_type: {
        type: 'string',
        enum: ['line', 'bar', 'area', 'pie', 'table', 'kpi', 'treemap'],
      },
      title: { type: 'string' },
      x_field: { type: 'string', description: 'Column for the x-axis (or category)' },
      y_fields: {
        type: 'array',
        items: { type: 'string' },
        description: 'Columns for the y-axis (multiple for stacked/grouped charts)',
      },
      formatter: {
        type: 'string',
        enum: ['currency', 'number', 'percent'],
        description: 'Value formatter',
      },
    },
    required: ['query_label', 'chart_type', 'title'],
  },
  async handler(input, ctx) {
    const queryLabel = String(input.query_label ?? '');
    const chartType = String(input.chart_type ?? 'table');
    const title = String(input.title ?? 'Untitled');
    const xField = input.x_field ? String(input.x_field) : undefined;
    const yFields = Array.isArray(input.y_fields) ? input.y_fields.map(String) : undefined;
    const formatter = input.formatter ? String(input.formatter) : 'number';

    let chartId: string | undefined;
    try {
      const db = await getDb();
      const [chart] = await db
        .insert(generatedCharts)
        .values({
          conversationId: ctx.conversationId,
          messageId: '00000000-0000-0000-0000-000000000000',
          chartType,
          queryConfig: { query_label: queryLabel, x_field: xField, y_fields: yFields },
          displayConfig: { title, formatter },
          executedAt: new Date(),
        })
        .returning();
      chartId = chart?.id;
    } catch {
      // Persist is best-effort; rendering does not depend on having a row.
      // A real messageId requires plumbing through the chat service; deferred.
    }
    return {
      chart_id: chartId,
      ready: true,
      chart_type: chartType,
      title,
      query_label: queryLabel,
      x_field: xField,
      y_fields: yFields,
      formatter,
    };
  },
};
