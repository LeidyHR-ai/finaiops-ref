'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Checkbox } from '@/components/ui/checkbox';
import { useGlobalFilters } from '@/lib/filters/use-global-filters';

interface SubOption {
  sub_account_id: string;
  sub_account_name: string;
}

export function SubAccountFilter() {
  const [filters, setFilters] = useGlobalFilters();
  const [subs, setSubs] = useState<SubOption[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/dimensions/subs')
      .then((r) => r.json())
      .then((data) => {
        setSubs(data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const label =
    filters.subs.length === 0
      ? 'Todas las subs'
      : filters.subs.length === 1
        ? (subs.find((s) => s.sub_account_id === filters.subs[0])?.sub_account_name ?? 'Una sub')
        : `${filters.subs.length} subs`;

  function toggle(id: string) {
    const checked = filters.subs.includes(id);
    setFilters({
      subs: checked ? filters.subs.filter((x) => x !== id) : [...filters.subs, id],
    });
  }

  return (
    <Popover>
      <PopoverTrigger render={<Button variant="outline" size="sm" className="h-7 px-3 text-xs" />}>
        {label}
      </PopoverTrigger>
      <PopoverContent className="w-72 p-2" align="start">
        <div className="mb-2 px-2 text-xs font-medium">Subscriptions</div>
        {loading && <p className="text-muted-foreground px-2 text-xs">Cargando…</p>}
        {!loading &&
          subs.map((s) => {
            const checked = filters.subs.includes(s.sub_account_id);
            return (
              <button
                key={s.sub_account_id}
                onClick={() => toggle(s.sub_account_id)}
                className="hover:bg-accent flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm"
                type="button"
              >
                <Checkbox checked={checked} />
                <span>{s.sub_account_name}</span>
              </button>
            );
          })}
        {filters.subs.length > 0 && (
          <div className="mt-2 border-t pt-2">
            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground h-7 w-full text-xs"
              onClick={() => setFilters({ subs: [] })}
            >
              Limpiar selección
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
