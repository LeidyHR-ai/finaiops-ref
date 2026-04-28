export interface ToolContext {
  userId: string;
  conversationId: string;
  activeDashboardId?: string | null;
}

export interface ToolDefinition {
  name: string;
  description: string;
  input_schema: {
    type: 'object';
    properties: Record<string, unknown>;
    required: string[];
  };
  handler: (input: Record<string, unknown>, ctx: ToolContext) => Promise<unknown>;
}
