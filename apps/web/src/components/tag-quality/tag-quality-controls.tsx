'use client';

import { useEffect, useState } from 'react';
import { useQueryStates, parseAsString } from 'nuqs';

interface DetectedTag {
  tag_key: string;
  total_cost: number;
  values_count: number;
}

const FALLBACK_OPTIONS = ['Application_Service', 'Environment'];

export function TagQualityControls() {
  const [options, setOptions] = useState<string[]>(FALLBACK_OPTIONS);
  const [{ tag }, setState] = useQueryStates(
    { tag: parseAsString.withDefault('Application_Service') },
    { shallow: false },
  );

  useEffect(() => {
    let cancelled = false;
    fetch('/api/tag-contract/detected-tags')
      .then((r) => r.json())
      .then((data: { detected?: DetectedTag[] }) => {
        if (cancelled) return;
        const fetched = (data.detected ?? []).map((d) => d.tag_key);
        if (fetched.length > 0) setOptions(fetched);
        // si fetched vacío, mantenemos FALLBACK_OPTIONS
      })
      .catch(() => {
        // En error, FALLBACK_OPTIONS ya está como default
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="flex flex-col">
      <label className="text-muted-foreground text-xs">Tag clave</label>
      <select
        value={tag}
        onChange={(e) => setState({ tag: e.target.value })}
        className="h-7 rounded border px-2 text-sm"
      >
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </div>
  );
}
