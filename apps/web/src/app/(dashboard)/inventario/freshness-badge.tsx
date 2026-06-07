'use client';

import { useEffect, useState } from 'react';

type FreshnessBadgeProps = {
  lastSync: Date | null;
  resourceCount: number;
};

function formatDuration(ms: number): string {
  const totalMinutes = Math.max(0, Math.floor(ms / 60000));
  if (totalMinutes < 60) {
    return `${totalMinutes} min`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours} h ${minutes} min`;
}

function FreshnessBadge({ lastSync, resourceCount }: FreshnessBadgeProps) {
  // nowMs como state con lazy init evita llamar Date.now() durante render
  // (regla react-hooks de pureza). El interval lo refresca cada 60s.
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 60_000);

    return () => {
      clearInterval(interval);
    };
  }, []);

  if (!lastSync) {
    return <span className="text-muted-foreground text-sm">Sin sincronización previa</span>;
  }

  const diffMs = Math.max(0, nowMs - lastSync.getTime());
  const diffHours = diffMs / 3_600_000;

  let colorClass: string;
  if (diffHours < 3) {
    colorClass = 'text-muted-foreground';
  } else if (diffHours < 12) {
    colorClass = 'text-amber-600';
  } else {
    colorClass = 'text-red-600';
  }

  const duration = formatDuration(diffMs);

  return (
    <span className={`text-sm ${colorClass}`}>
      Última sincronización: hace {duration} · {resourceCount} recursos
    </span>
  );
}

export default FreshnessBadge;
