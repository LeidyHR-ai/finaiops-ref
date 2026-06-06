'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Contract } from '@/lib/tag-quality/contract-types';

interface SubOption {
  sub_account_id: string;
  sub_account_name: string;
}

interface Props {
  contract: Contract;
  subs: SubOption[];
}

export function SubOverrideForm({ contract, subs }: Props) {
  const router = useRouter();
  const requiredKeys = contract.keys.filter((k) => k.isRequired);
  const [subAccountId, setSubAccountId] = useState(subs[0]?.sub_account_id ?? '');
  const [keyName, setKeyName] = useState(requiredKeys[0]?.name ?? '');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/tag-contract/sub-override', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subAccountId, keyName, notes: notes || undefined }),
      });
      if (!res.ok) {
        const j = (await res.json()) as { error?: string };
        throw new Error(j.error ?? 'error');
      }
      setNotes('');
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  if (requiredKeys.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        El contrato vigente no tiene keys requeridas — no hay nada que exceptuar.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <select
        className="block w-full border p-1 text-sm"
        value={subAccountId}
        onChange={(e) => setSubAccountId(e.target.value)}
      >
        {subs.map((s) => (
          <option key={s.sub_account_id} value={s.sub_account_id}>
            {s.sub_account_name} ({s.sub_account_id})
          </option>
        ))}
      </select>
      <select
        className="block w-full border p-1 text-sm"
        value={keyName}
        onChange={(e) => setKeyName(e.target.value)}
      >
        {requiredKeys.map((k) => (
          <option key={k.name} value={k.name}>
            {k.name}
          </option>
        ))}
      </select>
      <input
        className="block w-full border p-1 text-sm"
        placeholder="Justificación (opcional)"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
      />
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button
        type="button"
        className="rounded bg-blue-600 px-3 py-1 text-sm text-white disabled:opacity-50"
        disabled={!subAccountId || !keyName || submitting}
        onClick={submit}
      >
        {submitting ? 'Creando excepción...' : 'Crear excepción'}
      </button>
    </div>
  );
}
