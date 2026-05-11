'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { MessageSquare, X } from 'lucide-react';
import { ChatPanel } from '@/components/chat/chat-panel';
import { ensureActiveConversation } from '@/server/actions/conversations';

export function ChatPanelContainer() {
  const [open, setOpen] = useState(false);
  const [convId, setConvId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function openPanel() {
    setError(null);
    if (!convId) {
      try {
        const id = await ensureActiveConversation();
        setConvId(id);
      } catch (e) {
        setError((e as Error).message);
      }
    }
    setOpen(true);
  }

  if (!open) {
    return (
      <Button
        variant="outline"
        size="icon"
        className="fixed right-6 bottom-6 shadow-lg"
        onClick={openPanel}
        aria-label="Abrir asistente IA"
      >
        <MessageSquare className="h-4 w-4" />
      </Button>
    );
  }

  return (
    <aside className="bg-background flex w-[520px] flex-col border-l">
      <div className="flex h-12 items-center justify-between border-b px-4">
        <span className="text-sm font-medium">Asistente IA</span>
        <Button variant="ghost" size="icon" onClick={() => setOpen(false)}>
          <X className="h-4 w-4" />
        </Button>
      </div>
      <div className="flex-1 overflow-hidden">
        {error ? (
          <div className="text-muted-foreground p-4 text-sm">
            <p className="text-red-600">No se pudo iniciar la conversación.</p>
            <p className="mt-1 text-xs">{error}</p>
            <p className="mt-2 text-xs">
              Asegurate de tener la base Postgres conectada y migraciones aplicadas.
            </p>
          </div>
        ) : convId ? (
          <ChatPanel conversationId={convId} />
        ) : (
          <div className="text-muted-foreground p-4 text-sm">Iniciando conversación…</div>
        )}
      </div>
    </aside>
  );
}
