'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { MessageSquare, X } from 'lucide-react';

export function ChatPanelContainer() {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <Button
        variant="outline"
        size="icon"
        className="fixed right-6 bottom-6 shadow-lg"
        onClick={() => setOpen(true)}
        aria-label="Abrir asistente IA"
      >
        <MessageSquare className="h-4 w-4" />
      </Button>
    );
  }
  return (
    <aside className="w-96 border-l">
      <div className="flex h-12 items-center justify-between border-b px-4">
        <span className="text-sm font-medium">Asistente IA</span>
        <Button variant="ghost" size="icon" onClick={() => setOpen(false)}>
          <X className="h-4 w-4" />
        </Button>
      </div>
      <div className="text-muted-foreground flex h-[calc(100vh-3rem)] items-center justify-center p-4 text-center text-sm">
        Chat IA — implementación en Phase 8.
      </div>
    </aside>
  );
}
