'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { ContractKey } from '@/lib/tag-quality/contract-types';

interface Props {
  initialKeys?: ContractKey[];
}

export function ContractWizard({ initialKeys = [] }: Props) {
  const router = useRouter();
  const [keys, setKeys] = useState<ContractKey[]>(initialKeys);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function addKey() {
    setKeys([...keys, { name: '', isRequired: false, values: [{ name: null, isOpenSet: true }] }]);
  }

  function updateKeyName(idx: number, name: string) {
    const next = [...keys];
    const current = next[idx];
    if (!current) return;
    next[idx] = { ...current, name };
    setKeys(next);
  }

  function toggleRequired(idx: number) {
    const next = [...keys];
    const current = next[idx];
    if (!current) return;
    next[idx] = { ...current, isRequired: !current.isRequired };
    setKeys(next);
  }

  function toggleOpenSet(idx: number) {
    const next = [...keys];
    const current = next[idx];
    if (!current) return;
    const isOpenSet = !current.values[0]?.isOpenSet;
    next[idx] = {
      ...current,
      values: isOpenSet ? [{ name: null, isOpenSet: true }] : [{ name: '', isOpenSet: false }],
    };
    setKeys(next);
  }

  function updateValueAt(keyIdx: number, valIdx: number, name: string) {
    const next = [...keys];
    const current = next[keyIdx];
    if (!current) return;
    const values = [...current.values];
    values[valIdx] = { name, isOpenSet: false };
    next[keyIdx] = { ...current, values };
    setKeys(next);
  }

  function addValueToKey(keyIdx: number) {
    const next = [...keys];
    const current = next[keyIdx];
    if (!current) return;
    next[keyIdx] = {
      ...current,
      values: [...current.values, { name: '', isOpenSet: false }],
    };
    setKeys(next);
  }

  function removeKey(idx: number) {
    setKeys(keys.filter((_, i) => i !== idx));
  }

  function validateAndClean(): { ok: true; keys: ContractKey[] } | { ok: false; error: string } {
    const names = new Set<string>();
    const cleaned: ContractKey[] = [];
    for (const k of keys) {
      const name = k.name.trim();
      if (!name) {
        return { ok: false, error: 'Cada key necesita un nombre (no puede quedar vacío).' };
      }
      if (names.has(name)) {
        return { ok: false, error: `La key "${name}" aparece más de una vez en el contrato.` };
      }
      names.add(name);
      const isOpenSet = k.values[0]?.isOpenSet ?? false;
      if (isOpenSet) {
        cleaned.push({ name, isRequired: k.isRequired, values: [{ name: null, isOpenSet: true }] });
      } else {
        const realValues = k.values
          .map((v) => (v.name ?? '').trim())
          .filter((s) => s !== '')
          .map((s) => ({ name: s, isOpenSet: false }));
        if (realValues.length === 0) {
          return {
            ok: false,
            error: `La key "${name}" no tiene values: marca "Values libres" o escribe al menos un value canónico.`,
          };
        }
        cleaned.push({ name, isRequired: k.isRequired, values: realValues });
      }
    }
    return { ok: true, keys: cleaned };
  }

  async function submit() {
    setSubmitting(true);
    setError(null);
    const validation = validateAndClean();
    if (!validation.ok) {
      setError(validation.error);
      setSubmitting(false);
      return;
    }
    try {
      const res = await fetch('/api/tag-contract/sign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keys: validation.keys }),
      });
      if (!res.ok) {
        const j = (await res.json()) as { error?: string };
        throw new Error(j.error ?? 'error');
      }
      router.push('/tag-quality/contract');
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      {keys.map((k, idx) => (
        <div key={idx} className="rounded border p-3">
          <div className="flex items-center justify-between">
            <input
              className="border-b px-1 font-mono text-sm"
              placeholder="Nombre de la key (ej. Application_Service)"
              value={k.name}
              onChange={(e) => updateKeyName(idx, e.target.value)}
            />
            <label className="text-xs">
              <input type="checkbox" checked={k.isRequired} onChange={() => toggleRequired(idx)} />{' '}
              Requerida
            </label>
            <button type="button" className="text-xs text-red-600" onClick={() => removeKey(idx)}>
              ✕
            </button>
          </div>
          <div className="mt-2">
            <label className="text-xs">
              <input
                type="checkbox"
                checked={k.values[0]?.isOpenSet ?? false}
                onChange={() => toggleOpenSet(idx)}
              />{' '}
              Values libres (cualquier value vale)
            </label>
            {!k.values[0]?.isOpenSet && (
              <div className="mt-2 space-y-1">
                {k.values.map((v, vIdx) => (
                  <input
                    key={vIdx}
                    className="block w-full border-b px-1 text-xs"
                    placeholder="value canónico"
                    value={v.name ?? ''}
                    onChange={(e) => updateValueAt(idx, vIdx, e.target.value)}
                  />
                ))}
                <button
                  type="button"
                  className="text-xs underline"
                  onClick={() => addValueToKey(idx)}
                >
                  + value
                </button>
              </div>
            )}
          </div>
        </div>
      ))}

      <button type="button" className="rounded border px-3 py-1 text-sm" onClick={addKey}>
        + Agregar key
      </button>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <button
        type="button"
        className="rounded bg-blue-600 px-4 py-2 text-sm text-white disabled:opacity-50"
        disabled={keys.length === 0 || submitting}
        onClick={submit}
      >
        {submitting ? 'Firmando...' : 'Firmar contrato'}
      </button>
    </div>
  );
}
