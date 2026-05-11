'use client';

import { useState, useRef, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Copy, Check, Wrench } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ChartBlock, type ChartSpec, type ChartRow } from './chart-block';
import { MarkdownMessage } from './markdown-message';

interface ChatMessage {
  role: 'user' | 'assistant' | 'tool';
  content?: string;
  charts?: ChartSpec[];
  toolCalls?: string[];
}

interface ChatPanelProps {
  conversationId: string;
}

interface StreamEvent {
  type: 'text' | 'tool_use' | 'tool_result' | 'done' | 'error';
  data: {
    text?: string;
    name?: string;
    result?: {
      label?: string;
      rows?: ChartRow[];
      chart_id?: string;
      chart_type?: string;
      title?: string;
      query_label?: string;
      x_field?: string;
      y_fields?: string[];
      formatter?: 'currency' | 'number' | 'percent';
      ready?: boolean;
      error?: string;
    };
  };
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          // clipboard unavailable, ignore
        }
      }}
      className="text-muted-foreground hover:text-foreground absolute top-1 right-1 rounded p-1 opacity-0 transition-opacity group-hover:opacity-100"
      aria-label="Copiar mensaje"
    >
      {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
    </button>
  );
}

export function ChatPanel({ conversationId }: ChatPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [modelMode, setModelMode] = useState<'default' | 'deep'>('default');
  const scrollRef = useRef<HTMLDivElement>(null);
  const queryRowsRef = useRef<Map<string, ChartRow[]>>(new Map());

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
            const parsed = JSON.parse(payload) as StreamEvent;
            if (parsed.type === 'text' && parsed.data.text) {
              assistantBuffer += parsed.data.text;
              setMessages((m) => {
                if (m.length === 0) return m;
                const copy = [...m];
                const last = copy[copy.length - 1]!;
                copy[copy.length - 1] = {
                  ...last,
                  role: 'assistant',
                  content: assistantBuffer,
                };
                return copy;
              });
            } else if (parsed.type === 'tool_use' && parsed.data.name) {
              const name = parsed.data.name;
              setMessages((m) => {
                if (m.length === 0) return m;
                const copy = [...m];
                const last = copy[copy.length - 1]!;
                copy[copy.length - 1] = {
                  ...last,
                  role: 'assistant',
                  toolCalls: [...(last.toolCalls ?? []), name],
                };
                return copy;
              });
            } else if (parsed.type === 'tool_result' && parsed.data.name) {
              const result = parsed.data.result;
              if (!result || result.error) continue;
              if (
                (parsed.data.name === 'run_focus_query' || parsed.data.name === 'run_app_query') &&
                result.label &&
                Array.isArray(result.rows)
              ) {
                queryRowsRef.current.set(result.label, result.rows);
              } else if (
                parsed.data.name === 'propose_chart' &&
                result.chart_type &&
                result.title &&
                result.query_label
              ) {
                const spec: ChartSpec = {
                  chart_id: result.chart_id,
                  chart_type: result.chart_type,
                  title: result.title,
                  query_label: result.query_label,
                  x_field: result.x_field,
                  y_fields: result.y_fields,
                  formatter: result.formatter,
                };
                setMessages((m) => {
                  if (m.length === 0) return m;
                  const copy = [...m];
                  const last = copy[copy.length - 1]!;
                  copy[copy.length - 1] = {
                    ...last,
                    role: 'assistant',
                    charts: [...(last.charts ?? []), spec],
                  };
                  return copy;
                });
              }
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

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {messages.length === 0 && (
          <p className="text-muted-foreground text-sm">
            Preguntá sobre costos, anomalías, tags. Ej: &ldquo;¿cuánto gasté en Storage el mes
            pasado?&rdquo;
          </p>
        )}
        <div className="space-y-3">
          {messages.map((m, i) => (
            <div key={i} className="space-y-2">
              {m.content && (
                <div
                  className={cn(
                    'group relative rounded-md px-3 py-2',
                    m.role === 'user' && 'bg-muted text-sm whitespace-pre-wrap',
                    m.role === 'assistant' && 'bg-card border',
                  )}
                >
                  {m.role === 'assistant' ? <MarkdownMessage text={m.content} /> : m.content}
                  <CopyButton text={m.content} />
                </div>
              )}
              {m.charts?.map((spec, j) => (
                <ChartBlock
                  key={spec.chart_id ?? `${i}-${j}`}
                  spec={spec}
                  rows={queryRowsRef.current.get(spec.query_label)}
                />
              ))}
              {m.role === 'assistant' && m.toolCalls && m.toolCalls.length > 0 && (
                <details className="text-muted-foreground text-xs">
                  <summary className="hover:text-foreground inline-flex cursor-pointer items-center gap-1">
                    <Wrench className="h-3 w-3" />
                    {m.toolCalls.length} {m.toolCalls.length === 1 ? 'tool' : 'tools'} usadas
                  </summary>
                  <ul className="mt-1 ml-5 list-disc">
                    {m.toolCalls.map((t, k) => (
                      <li key={k} className="font-mono">
                        {t}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          ))}
        </div>
      </div>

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
