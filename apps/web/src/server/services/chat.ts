import { getAnthropicClient, MODELS } from '@/lib/anthropic/client';
import { TOOLS_BY_NAME, toolsToAnthropicFormat } from '@/lib/anthropic/tools/registry';
import { buildSystemPrompt } from '@/lib/anthropic/prompts/system';
import { getDb } from '@/lib/postgres/client';
import { conversations, messages } from '@/lib/postgres/schema';
import { and, eq } from 'drizzle-orm';
import type {
  Message as AnthropicMessage,
  MessageParam,
  TextBlock,
  ToolUseBlock,
} from '@anthropic-ai/sdk/resources/messages';
import type { ToolContext } from '@/lib/anthropic/tools/types';

export interface RunChatOptions {
  userId: string;
  userEmail: string;
  conversationId: string;
  userMessage: string;
  modelMode: 'default' | 'deep';
}

export interface ChatChunk {
  type: 'text' | 'tool_use' | 'tool_result' | 'done' | 'error';
  data: unknown;
}

export async function* runChatTurn(opts: RunChatOptions): AsyncGenerator<ChatChunk> {
  const db = await getDb();
  const [conv] = await db
    .select()
    .from(conversations)
    .where(and(eq(conversations.id, opts.conversationId), eq(conversations.ownerId, opts.userId)));
  if (!conv) {
    yield { type: 'error', data: { message: 'Conversation not found' } };
    return;
  }

  await db.insert(messages).values({
    conversationId: opts.conversationId,
    role: 'user',
    content: { text: opts.userMessage },
  });

  const history = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, opts.conversationId))
    .orderBy(messages.createdAt)
    .limit(40);

  const anthropicMessages: MessageParam[] = history.map((m) => {
    const c = m.content as { text?: string } | unknown;
    if (m.role === 'tool') {
      return { role: 'user', content: JSON.stringify(c) };
    }
    if (typeof c === 'object' && c !== null && 'text' in c) {
      return {
        role: m.role === 'user' ? 'user' : 'assistant',
        content: (c as { text: string }).text,
      };
    }
    return {
      role: m.role === 'user' ? 'user' : 'assistant',
      content: JSON.stringify(c),
    };
  });

  const anthropic = await getAnthropicClient();
  const system = buildSystemPrompt({ userEmail: opts.userEmail });
  const ctx: ToolContext = {
    userId: opts.userId,
    userEmail: opts.userEmail,
    conversationId: opts.conversationId,
    activeDashboardId: conv.activeDashboardId,
  };

  const model = opts.modelMode === 'deep' ? MODELS.deep : MODELS.default;

  for (let turn = 0; turn < 10; turn++) {
    let finalMessage: AnthropicMessage;
    try {
      finalMessage = await anthropic.messages.create({
        model,
        max_tokens: 4096,
        system: [
          {
            type: 'text',
            text: system,
            cache_control: { type: 'ephemeral' },
          },
        ],
        messages: anthropicMessages,
        tools: toolsToAnthropicFormat(),
      });
    } catch (e) {
      yield { type: 'error', data: { message: (e as Error).message } };
      return;
    }

    for (const block of finalMessage.content) {
      if (block.type === 'text') {
        yield { type: 'text', data: { text: (block as TextBlock).text } };
      } else if (block.type === 'tool_use') {
        yield {
          type: 'tool_use',
          data: { name: (block as ToolUseBlock).name, input: (block as ToolUseBlock).input },
        };
      }
    }

    await db.insert(messages).values({
      conversationId: opts.conversationId,
      role: 'assistant',
      content: finalMessage.content,
      tokenUsage: finalMessage.usage,
    });

    if (finalMessage.stop_reason !== 'tool_use') break;

    const toolUses = finalMessage.content.filter((b): b is ToolUseBlock => b.type === 'tool_use');
    const toolResults: Array<{ type: 'tool_result'; tool_use_id: string; content: string }> = [];
    for (const tu of toolUses) {
      const tool = TOOLS_BY_NAME[tu.name];
      const result = tool
        ? await tool.handler(tu.input as Record<string, unknown>, ctx)
        : { error: `Unknown tool: ${tu.name}` };
      yield { type: 'tool_result', data: { name: tu.name, result } };
      toolResults.push({
        type: 'tool_result',
        tool_use_id: tu.id,
        content: JSON.stringify(result),
      });
    }

    anthropicMessages.push({ role: 'assistant', content: finalMessage.content });
    anthropicMessages.push({ role: 'user', content: toolResults });

    await db.insert(messages).values({
      conversationId: opts.conversationId,
      role: 'tool',
      content: { tool_results: toolResults },
    });
  }

  yield { type: 'done', data: {} };
}
