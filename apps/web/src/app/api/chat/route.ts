import { NextRequest } from 'next/server';
import { auth } from '@/lib/auth/config';
import { runChatTurn } from '@/server/services/chat';

export const runtime = 'nodejs';

interface ChatRequestBody {
  conversationId: string;
  userMessage: string;
  modelMode?: 'default' | 'deep';
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) return new Response('Unauthorized', { status: 401 });
  const userId = (session.user as { id?: string }).id;
  if (!userId) return new Response('Unauthorized', { status: 401 });

  let body: ChatRequestBody;
  try {
    body = (await req.json()) as ChatRequestBody;
  } catch {
    return new Response('Invalid JSON', { status: 400 });
  }
  if (!body.conversationId || !body.userMessage) {
    return new Response('Missing fields', { status: 400 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      try {
        for await (const chunk of runChatTurn({
          userId,
          userEmail: session.user!.email!,
          conversationId: body.conversationId,
          userMessage: body.userMessage,
          modelMode: body.modelMode === 'deep' ? 'deep' : 'default',
        })) {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(chunk)}\n\n`));
        }
        controller.enqueue(encoder.encode(`data: [DONE]\n\n`));
        controller.close();
      } catch (e) {
        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({ type: 'error', data: { message: (e as Error).message } })}\n\n`,
          ),
        );
        controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
    },
  });
}
