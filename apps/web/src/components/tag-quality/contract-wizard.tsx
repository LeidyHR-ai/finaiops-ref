'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { XIcon } from 'lucide-react';
import type { ContractKey } from '@/lib/tag-quality/contract-types';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface Props {
  initialKeys?: ContractKey[];
}

interface DetectedTag {
  tag_key: string;
  total_cost: number;
  values_count: number;
}

type DetectedStatus = 'loading' | 'error' | 'ready';

export function ContractWizard({ initialKeys = [] }: Props) {
  const router = useRouter();
  const [keys, setKeys] = useState<ContractKey[]>(initialKeys);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detected, setDetected] = useState<DetectedTag[]>([]);
  // Sprint 6 (M25): state machine explícita reemplazando el boolean
  // `loadingDetected`. Antes el `.catch` reseteaba a vacío y la UI mentía
  // diciendo "No se detectaron etiquetas" cuando en realidad el fetch falló.
  const [detectedStatus, setDetectedStatus] = useState<DetectedStatus>('loading');
  const cancelledRef = useRef(false);

  // `fetchDetected` no toca setDetectedStatus('loading') porque la sync
  // setState dentro de un effect dispara react-hooks/set-state-in-effect.
  // El initial state ya es 'loading'; el retry handler dispara setStatus
  // desde un event handler, donde sí es válido.
  const fetchDetected = useCallback(() => {
    fetch('/api/tag-contract/detected-tags')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data: { detected: DetectedTag[] }) => {
        if (cancelledRef.current) return;
        setDetected(data.detected ?? []);
        setDetectedStatus('ready');
      })
      .catch(() => {
        // La lista es enriquecimiento (el path manual sigue habilitado),
        // pero ya NO es silent: el usuario ve "error" + Reintentar.
        if (cancelledRef.current) return;
        setDetectedStatus('error');
      });
  }, []);

  const retryDetected = useCallback(() => {
    setDetectedStatus('loading');
    fetchDetected();
  }, [fetchDetected]);

  useEffect(() => {
    cancelledRef.current = false;
    fetchDetected();
    return () => {
      cancelledRef.current = true;
    };
  }, [fetchDetected]);

  const usedKeyNames = new Set(keys.map((k) => k.name.trim().toLowerCase()).filter(Boolean));

  function addKey() {
    setKeys([...keys, { name: '', isRequired: false, values: [{ name: null, isOpenSet: true }] }]);
  }

  function addDetectedKey(tagKey: string) {
    if (usedKeyNames.has(tagKey.toLowerCase())) return;
    setKeys([
      ...keys,
      { name: tagKey, isRequired: false, values: [{ name: null, isOpenSet: true }] },
    ]);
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
        return { ok: false, error: 'Cada etiqueta necesita un nombre (no puede quedar vacío).' };
      }
      if (names.has(name)) {
        return {
          ok: false,
          error: `La etiqueta "${name}" aparece más de una vez en el contrato.`,
        };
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
            error: `La etiqueta "${name}" no tiene valores: marque "Valores libres" o escriba al menos un valor canónico.`,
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
        throw new Error(j.error ?? 'No pudimos firmar el contrato. Reintente.');
      }
      router.push('/tag-quality/contract');
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  const fmtMoney = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  });

  return (
    <div className="space-y-4">
      <Card size="sm" className="bg-muted/40 px-3">
        <h4 className="text-sm font-medium">Tags detectados en los datos del tenant</h4>
        <p className="text-muted-foreground mt-1 text-xs">
          Estas etiquetas ya aparecen en el workspace de Fabric (últimos 90 días). Haga clic en una
          para agregarla al contrato. Por defecto queda como &quot;Valores libres&quot; — ajuste si
          requiere valores cerrados.
        </p>
        {detectedStatus === 'loading' ? (
          <p className="text-muted-foreground mt-2 text-xs">Detectando etiquetas…</p>
        ) : detectedStatus === 'error' ? (
          <p className="text-muted-foreground mt-2 text-xs">
            No pudimos detectar etiquetas.{' '}
            <Button type="button" variant="link" size="xs" className="px-0" onClick={retryDetected}>
              Reintentar
            </Button>{' '}
            o agregue etiquetas manualmente con <strong>+ Agregar etiqueta</strong>.
          </p>
        ) : detected.length === 0 ? (
          <p className="text-muted-foreground mt-2 text-xs">
            No se detectaron etiquetas en los datos. Empiece desde cero con &quot;+ Agregar
            etiqueta&quot;.
          </p>
        ) : (
          <ul className="mt-3 space-y-1.5 text-xs">
            {detected.map((d) => {
              const alreadyAdded = usedKeyNames.has(d.tag_key.toLowerCase());
              return (
                <li key={d.tag_key} className="flex items-center justify-between gap-3">
                  <span className="font-mono">{d.tag_key}</span>
                  <span className="text-muted-foreground flex items-center gap-3">
                    <span className="tabular-nums">{fmtMoney.format(d.total_cost)}/90d</span>
                    <span>· {d.values_count} valores</span>
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      disabled={alreadyAdded}
                      onClick={() => addDetectedKey(d.tag_key)}
                    >
                      {alreadyAdded ? 'agregada' : '+ agregar'}
                    </Button>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {keys.map((k, idx) => (
        <Card key={idx} size="sm" className="px-3">
          <div className="flex items-center gap-3">
            <Input
              className="flex-1 font-mono"
              placeholder="Nombre de la etiqueta (ej. Application_Service)"
              value={k.name}
              onChange={(e) => updateKeyName(idx, e.target.value)}
              aria-label={`Nombre de la etiqueta ${idx + 1}`}
            />
            <Label className="cursor-pointer text-xs whitespace-nowrap">
              <Checkbox checked={k.isRequired} onCheckedChange={() => toggleRequired(idx)} />
              <span>Requerida</span>
            </Label>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Quitar la etiqueta ${k.name || idx + 1}`}
              onClick={() => removeKey(idx)}
            >
              <XIcon />
            </Button>
          </div>
          <div className="mt-3">
            <Label className="cursor-pointer text-xs">
              <Checkbox
                checked={k.values[0]?.isOpenSet ?? false}
                onCheckedChange={() => toggleOpenSet(idx)}
              />
              <span>Valores libres (cualquier valor es aceptado)</span>
            </Label>
            {!k.values[0]?.isOpenSet && (
              <div className="mt-3 space-y-2">
                {k.values.map((v, vIdx) => (
                  <Input
                    key={vIdx}
                    placeholder="valor canónico"
                    value={v.name ?? ''}
                    onChange={(e) => updateValueAt(idx, vIdx, e.target.value)}
                    aria-label={`Valor canónico ${vIdx + 1} de ${k.name || `etiqueta ${idx + 1}`}`}
                  />
                ))}
                <Button
                  type="button"
                  variant="link"
                  size="xs"
                  className="px-0"
                  onClick={() => addValueToKey(idx)}
                >
                  + valor
                </Button>
              </div>
            )}
          </div>
        </Card>
      ))}

      <Button type="button" variant="outline" size="sm" onClick={addKey}>
        + Agregar etiqueta
      </Button>

      {error && (
        <p className="text-destructive text-sm" role="alert">
          {error}
        </p>
      )}

      <div>
        <Button type="button" disabled={keys.length === 0 || submitting} onClick={submit}>
          {submitting ? 'Firmando…' : 'Firmar contrato'}
        </Button>
      </div>
    </div>
  );
}
