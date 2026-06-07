'use client';

import { useId, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Contract } from '@/lib/tag-quality/contract-types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface SubOption {
  sub_account_id: string;
  sub_account_name: string;
}

interface Props {
  contract: Contract;
  subs: SubOption[];
}

// Estilo task-específico para los native <select> aquí (M34): replica el
// contrato visual del <Input> primitive sin migrar al full <Select> primitive
// (Sprint 3 mantiene scope; full Select queda para Sprint 4+ si el formulario
// se sigue expandiendo).
const SELECT_CLASSES =
  'border-input bg-transparent dark:bg-input/30 focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-3 h-8 w-full rounded-lg border px-2.5 text-sm outline-none transition-colors disabled:cursor-not-allowed disabled:opacity-50';

export function SubOverrideForm({ contract, subs }: Props) {
  const router = useRouter();
  const requiredKeys = contract.keys.filter((k) => k.isRequired);
  const [subAccountId, setSubAccountId] = useState(subs[0]?.sub_account_id ?? '');
  const [keyName, setKeyName] = useState(requiredKeys[0]?.name ?? '');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const subId = useId();
  const keyId = useId();
  const notesId = useId();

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
        throw new Error(j.error ?? 'No pudimos crear la excepción. Reintente.');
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
        El contrato vigente no tiene etiquetas requeridas — no hay nada que exceptuar.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label htmlFor={subId} className="text-xs">
          Suscripción
        </Label>
        <select
          id={subId}
          className={SELECT_CLASSES}
          value={subAccountId}
          onChange={(e) => setSubAccountId(e.target.value)}
        >
          {subs.map((s) => (
            <option key={s.sub_account_id} value={s.sub_account_id}>
              {s.sub_account_name} ({s.sub_account_id})
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={keyId} className="text-xs">
          Key a exceptuar
        </Label>
        <select
          id={keyId}
          className={SELECT_CLASSES}
          value={keyName}
          onChange={(e) => setKeyName(e.target.value)}
        >
          {requiredKeys.map((k) => (
            <option key={k.name} value={k.name}>
              {k.name}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={notesId} className="text-xs">
          Justificación (opcional)
        </Label>
        <Input
          id={notesId}
          placeholder="Razón de la excepción"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>

      {error && (
        <p className="text-destructive text-sm" role="alert">
          {error}
        </p>
      )}

      <div>
        <Button type="button" disabled={!subAccountId || !keyName || submitting} onClick={submit}>
          {submitting ? 'Creando excepción…' : 'Crear excepción'}
        </Button>
      </div>
    </div>
  );
}
