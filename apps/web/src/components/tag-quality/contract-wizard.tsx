'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { XIcon } from 'lucide-react';
import type { ContractKey } from '@/lib/tag-quality/contract-types';
import { TAG_KEY_SAFE_RE } from '@/lib/tag-quality/tag-key-safe';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

interface Props {
  initialKeys?: ContractKey[];
}

interface DetectedTag {
  tag_key: string;
  total_cost: number;
  values_count: number;
}

type DetectedStatus = 'loading' | 'error' | 'ready';

type FooterStatus = 'idle' | 'computing-debounce' | 'computing' | 'ready' | 'error';

export function ContractWizard({ initialKeys = [] }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [keys, setKeys] = useState<ContractKey[]>(initialKeys);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detected, setDetected] = useState<DetectedTag[]>([]);
  // Sprint 6 (M25): state machine explícita reemplazando el boolean
  // `loadingDetected`. Antes el `.catch` reseteaba a vacío y la UI mentía
  // diciendo "No se detectaron etiquetas" cuando en realidad el fetch falló.
  const [detectedStatus, setDetectedStatus] = useState<DetectedStatus>('loading');
  const cancelledRef = useRef(false);
  // Sprint 2.5 (M17): highlight visual de la Card cuando el usuario llega con
  // ?prefill= y la etiqueta YA existía en initialKeys → scroll + ring 2 s.
  const [highlightedKeyName, setHighlightedKeyName] = useState<string | null>(null);
  const keyCardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const prefillAppliedRef = useRef(false);
  // Sprint 2.5 (M18): footer "$ que vas a gobernar este mes" — arquitectura
  // híbrida (A-M18-A): aproximación instantánea desde detected + cifra
  // exacta del server debounced 800 ms.
  const [footerStatus, setFooterStatus] = useState<FooterStatus>('idle');
  const [footerExact, setFooterExact] = useState<{ governed: number; total: number } | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);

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

  // Sprint 2.5 (M17): prefill via ?prefill=<keyname>. Corre una sola vez al
  // mount (prefillAppliedRef guard). Si la etiqueta ya estaba en initialKeys,
  // scroll + highlight 2 s; si no, append + highlight. Chars peligrosos →
  // silent ignore (sin toast, sin modal). A-M17-C.
  //
  // Las llamadas setState van dentro de setTimeout(..., 0) para evitar
  // `react-hooks/set-state-in-effect`: la regla bloquea setState
  // SÍNCRONO en el cuerpo del effect, pero permite el patrón async/callback.
  useEffect(() => {
    if (prefillAppliedRef.current) return;
    const prefill = searchParams.get('prefill');
    if (prefill === null) {
      prefillAppliedRef.current = true;
      return;
    }
    if (!TAG_KEY_SAFE_RE.test(prefill)) {
      prefillAppliedRef.current = true;
      return;
    }
    prefillAppliedRef.current = true;
    const existingIdx = keys.findIndex(
      (k) => k.name.trim().toLowerCase() === prefill.toLowerCase(),
    );
    if (existingIdx >= 0) {
      // Ya está: usar el casing original del initialKeys; el highlight se
      // ancla al nombre real para que el className condicional matchee.
      const existingName = keys[existingIdx]!.name;
      setTimeout(() => {
        keyCardRefs.current[existingIdx]?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
        setHighlightedKeyName(existingName);
      }, 0);
      setTimeout(() => setHighlightedKeyName(null), 2000);
    } else {
      setTimeout(() => {
        setKeys((prev) => [
          ...prev,
          { name: prefill, isRequired: false, values: [{ name: null, isOpenSet: true }] },
        ]);
        setHighlightedKeyName(prefill);
      }, 0);
      setTimeout(() => setHighlightedKeyName(null), 2000);
    }
    // Deps: queremos un único disparo al mount; keys solo se lee para el
    // lookup inicial vs initialKeys.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sprint 2.5 (M18): aproximación instantánea desde detected[]. Para cada
  // required del wizard, busca su total_cost (90 d) en detected; el approx
  // es el mínimo de los matches (proxy conservador de "todos juntos"). Si
  // ninguna required matchea detected o no hay required, approx = 0.
  const approxGoverned = useMemo(() => {
    if (detected.length === 0) return 0;
    const requiredNames = keys
      .filter((k) => k.isRequired && k.name.trim() !== '')
      .map((k) => k.name.trim().toLowerCase());
    if (requiredNames.length === 0) return 0;
    const matched = detected.filter((d) => requiredNames.includes(d.tag_key.toLowerCase()));
    if (matched.length === 0) return 0;
    return Math.min(...matched.map((d) => d.total_cost));
  }, [keys, detected]);

  // Sprint 2.5 (M18): required-sin-values para el warning muted. Una key
  // requerida sin valores ni isOpenSet quedaría bloqueando medición al
  // firmar. La estimación las incluye optimistamente (A-M18-B), pero el
  // wizard avisa.
  const requiredSinValues = useMemo(
    () =>
      keys.filter(
        (k) =>
          k.isRequired &&
          k.name.trim() !== '' &&
          !k.values.some((v) => v.isOpenSet || (v.name ?? '').trim() !== ''),
      ),
    [keys],
  );

  // Sprint 2.5 (M18): debounced fetch a /api/tag-contract/estimate-governance.
  // Cualquier cambio en keys cancela el debounce previo + abort fetch previo,
  // arma uno nuevo. keys.length === 0 cortocircuita a ready=0 (via setTimeout
  // para evitar setState-in-effect; el resto del state-machine ya corre dentro
  // del setTimeout debounce o del .then() del fetch).
  const lastTotalRef = useRef<number>(0);
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (abortRef.current) abortRef.current.abort();

    debounceRef.current = setTimeout(
      () => {
        // Empty contract → ready=0 sin total disponible. Lo dejamos dentro
        // del setTimeout para que setState corra fuera del effect body.
        if (keys.length === 0) {
          setFooterStatus('ready');
          setFooterExact({ governed: 0, total: 0 });
          return;
        }
        // Filtrar empty-name client-side para evitar 400 innecesarios. Si
        // tras el filtro no queda nada que mandar, cortocircuito ready=0
        // (mantiene el último total conocido para no romper la pantalla).
        const payloadKeys = keys
          .filter((k) => k.name.trim() !== '')
          .map((k) => ({ name: k.name.trim(), isRequired: k.isRequired }));
        if (payloadKeys.length === 0) {
          setFooterStatus('ready');
          setFooterExact({ governed: 0, total: lastTotalRef.current });
          return;
        }
        const controller = new AbortController();
        abortRef.current = controller;
        setFooterStatus('computing');
        fetch('/api/tag-contract/estimate-governance', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ keys: payloadKeys }),
          signal: controller.signal,
        })
          .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
          .then((data: { governed: number; total: number }) => {
            lastTotalRef.current = data.total;
            setFooterExact({ governed: data.governed, total: data.total });
            setFooterStatus('ready');
          })
          .catch((err: unknown) => {
            // AbortError = el usuario tipeó de nuevo antes de la response;
            // no es error visible.
            if ((err as { name?: string })?.name === 'AbortError') return;
            setFooterStatus('error');
          });
      },
      // Debounce 800 ms si hay keys; 0 si está vacío para reflejar el
      // estado "sin etiquetas" inmediatamente.
      keys.length === 0 ? 0 : 800,
    );

    // Marcamos "computing-debounce" dentro del callback para que setState no
    // corra sincrónicamente en el effect body.
    const markPending = setTimeout(() => {
      if (keys.length > 0) setFooterStatus('computing-debounce');
    }, 0);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      clearTimeout(markPending);
    };
  }, [keys]);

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
        <Card
          key={idx}
          size="sm"
          ref={(el) => {
            keyCardRefs.current[idx] = el;
          }}
          className={cn(
            'px-3',
            highlightedKeyName === k.name &&
              'ring-primary/50 ring-2 transition-shadow duration-300',
          )}
        >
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

      <GovernanceFooter
        status={footerStatus}
        exact={footerExact}
        approxGoverned={approxGoverned}
        keysCount={keys.length}
        requiredSinValues={requiredSinValues}
      />
    </div>
  );
}

// Sprint 2.5 (M18): footer-block "$ que va a gobernar este mes". Híbrido:
// muestra aproximación derivada de detected[] mientras el server computa la
// cifra exacta; reemplaza con la exacta al llegar `ready`; en `error` cae a
// la aproximación con un mensaje muted. NO usar hero-metric bento (PRODUCT.md
// anti-ref #1) — esto es contexto al pie del wizard, no eyebrow.
function GovernanceFooter({
  status,
  exact,
  approxGoverned,
  keysCount,
  requiredSinValues,
}: {
  status: FooterStatus;
  exact: { governed: number; total: number } | null;
  approxGoverned: number;
  keysCount: number;
  requiredSinValues: ContractKey[];
}) {
  const pct =
    status === 'ready' && exact && exact.total > 0
      ? Math.round((exact.governed / exact.total) * 100)
      : 0;
  const isEmpty = keysCount === 0 || (status === 'ready' && exact && exact.total === 0);

  return (
    <div className="border-foreground/10 text-muted-foreground mt-4 border-t pt-4 text-sm">
      <p>
        {isEmpty ? (
          <>Sin etiquetas requeridas, ningún gasto queda bajo gobierno este mes.</>
        ) : status === 'ready' && exact ? (
          <>
            Este contrato gobernaría{' '}
            <span className="text-foreground font-medium tabular-nums">
              {fmtCurrencyShort(exact.governed)}
            </span>{' '}
            de <span className="tabular-nums">{fmtCurrencyShort(exact.total)}</span> este mes —{' '}
            <span className="text-foreground font-medium">{pct}%</span>.
          </>
        ) : status === 'error' ? (
          <>
            No pudimos estimar el $ exacto. Mostrando aproximación de 90 días:{' '}
            <span className="text-foreground tabular-nums">
              ~{fmtCurrencyShort(approxGoverned)}
            </span>
            .
          </>
        ) : (
          <>
            Este contrato gobernaría{' '}
            <span className="text-foreground tabular-nums">
              ~{fmtCurrencyShort(approxGoverned)}
            </span>{' '}
            este mes (aproximación). <span className="text-xs">Estimando…</span>
          </>
        )}
      </p>
      {requiredSinValues.length > 0 && status === 'ready' && (
        <p className="mt-1 text-xs">
          ✱{' '}
          {requiredSinValues
            .slice(0, 3)
            .map((k) => k.name)
            .join(', ')}
          {requiredSinValues.length > 3 ? ` y ${requiredSinValues.length - 3} más` : ''} aún sin
          valores — al firmar quedará bloqueando medición.
        </p>
      )}
    </div>
  );
}

const FMT_CURRENCY_SHORT = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

function fmtCurrencyShort(n: number): string {
  return FMT_CURRENCY_SHORT.format(n);
}
