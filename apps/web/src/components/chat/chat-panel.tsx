'use client';

import { useState, useRef, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';

interface ChatMessage {
  role: 'user' | 'assistant' | 'tool';
  content: string;
}

interface ChatPanelProps {
  conversationId: string;
}

export function ChatPanel({ conversationId }: ChatPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [modelMode, setModelMode] = useState<'default' | 'deep'>('default');
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages]);

  async function send() {
    const text = input.trim();
    if (!text || streaming) return;
    setInput('');
    setMessages((m) => [...m, { role: 'user', content: text }]);
    setStreaming(true);

    let assistantBuffer = '';
    setMessages((m) => [...m, { role: 'assistant', content: '' }]);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversationId,
          userMessage: text,
          modelMode,
        }),
      });
      if (!res.ok || !res.body) {
        throw new Error(`HTTP ${res.status}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() ?? '';
        for (const evt of events) {
          if (!evt.startsWith('data:')) continue;
          const payload = evt.slice(5).trim();
          if (payload === '[DONE]') continue;
          try {
            const parsed = JSON.parse(payload) as {
              type: string;
              data: { text?: string; name?: string };
            };
            if (parsed.type === 'text' && parsed.data.text) {
              assistantBuffer += parsed.data.text;
              setMessages((m) => {
                const copy = [...m];
                copy[copy.length - 1] = { role: 'assistant', content: assistantBuffer };
                return copy;
              });
            } else if (parsed.type === 'tool_use' && parsed.data.name) {
              const note = `\n\n🔧 Usando tool: ${parsed.data.name}\n`;
              assistantBuffer += note;
              setMessages((m) => {
                const copy = [...m];
                copy[copy.length - 1] = { role: 'assistant', content: assistantBuffer };
                return copy;
              });
            }
          } catch {
            // ignore unparseable chunks
          }
        }
      }
    } catch (e) {
      setMessages((m) => [...m, { role: 'assistant', content: `Error: ${(e as Error).message}` }]);
    } finally {
      setStreaming(false);
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-12 items-center justify-between border-b px-4">
        <span className="text-sm font-medium">Asistente IA</span>
        <button
          type="button"
          onClick={() => setModelMode((m) => (m === 'deep' ? 'default' : 'deep'))}
          className="text-muted-foreground text-xs"
        >
          {modelMode === 'deep' ? '🧠 Profundo' : '⚡ Rápido'}
        </button>
      </div>

      <ScrollArea className="flex-1 px-4 py-3" ref={scrollRef}>
        {messages.length === 0 && (
          <p className="text-muted-foreground text-sm">
            Preguntá sobre costos, anomalías, tags. Ej: &ldquo;¿cuánto gasté en Storage el mes
            pasado?&rdquo;
          </p>
        )}
        <div className="space-y-3">
          {messages.map((m, i) => (
            <div
              key={i}
              className={cn(
                'rounded-md px-3 py-2 text-sm whitespace-pre-wrap',
                m.role === 'user' && 'bg-muted',
                m.role === 'assistant' && 'bg-card border',
              )}
            >
              {m.content}
            </div>
          ))}
        </div>
      </ScrollArea>

      <div className="border-t p-3">
        <div className="flex gap-2">
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                send();
              }
            }}
            placeholder="Escribí tu pregunta..."
            disabled={streaming}
            className="min-h-[44px] flex-1 resize-none"
          />
          <Button onClick={send} disabled={streaming || !input.trim()}>
            {streaming ? '...' : 'Enviar'}
          </Button>
        </div>
        <p className="text-muted-foreground mt-1 text-xs">⌘+Enter para enviar</p>
      </div>
    </div>
  );
}
