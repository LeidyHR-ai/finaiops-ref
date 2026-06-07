# Tag Analytics — Sprint 2.5 Spec (M17 anclar CTA, M18 wizard live $, M19 counterfactual excepciones)

**Fecha:** 2026-06-06
**Origen:** Auditoría Tag Analytics 2026-06-06, cluster Sprint 2.5 — los 3 hallazgos interactivos pendientes del audit (46 de ~50 ya cerrados).
**Framework:** /impeccable craft — todas las decisiones de diseño cerradas; spec ejecutable end-to-end.
**Status:** Ready-to-build. Branch destino: `feat/tag-quality-sprint-2-5`. No merge a main; solo push.

---

## 1. Feature Summary

Sprint 2.5 convierte la firma y mantenimiento del contrato en un acto consciente económicamente. Hoy el cliente descubre etiquetas no canónicas con costo alto sin un camino directo de anclaje, agrega/quita keys en el wizard sin ver cuánto $ adicional gobernaría, y crea excepciones por sub sin ver cuánto $ deja de gobernar. Sprint 2.5 cierra los tres puntos: CTA "Anclar como canónica" desde Explorer con prefill+scroll, footer híbrido "$ que vas a gobernar" en el wizard (aprox instantánea + reemplazo server-exact con debounce 800ms), y "$ que esta excepción deja sin gobernar" en lista de excepciones de `/contract` y como botón "Estimar impacto" en el form de creación.

## 2. Primary User Action por hallazgo

- **M17 (Anclar):** Cliente explora una key no canónica con costo > $0 este mes en `/tag-quality/coverage` → ve botón **Anclar como canónica en el contrato** en `NonContractCard` → llega a `/tag-quality/contract/edit?prefill=<keyname>` → si la key NO estaba, se agrega al state; si YA estaba, se hace scroll-to-key con highlight visual de 2 s.
- **M18 (Firmar con conciencia):** Cliente arma o reabre contrato → mientras agrega/quita/marca-requerida keys, footer del wizard muestra primero una **aproximación instantánea** computada client-side desde `detected` (`total_cost` 90 d ya cargado), y luego de 800 ms de quietud dispara un POST a un endpoint nuevo que devuelve la **cifra exacta del mes vigente** (optimista: required-sin-values se incluyen como si los valores ya estuvieran ahí + nota muted).
- **M19 (Exceptuar con conciencia):** Cliente entra a `/tag-quality/contract/sub-overrides`, elige sub + key, **clic explícito en "Estimar impacto"** → form muestra "Si exceptúa esta etiqueta para esta suscripción, dejará de gobernar $X este mes" (o "Sin impacto este mes — $0"). En `/tag-quality/contract`, la lista persistida de excepciones precomputa el delta en el server y muestra el sufijo "$ no-gobernado por esta excepción (mes): $X" debajo de cada `<li>`.

## 3. Design Direction

Heredado de Wave 2 / Sprint 2 / Sprint 4 sin overrides task-específicos:

- **Color strategy:** Restrained. `primary` solo en el CTA "Anclar como canónica" (única acción claramente accionable nueva). Footers/contadores live usan `text-muted-foreground` + `tabular-nums`. Warnings con `text-foreground` y cursive normal — sin amber, sin destructive (no es error).
- **Anchor references:** Stripe Dashboard (running totals en formularios), Linear (footer fijo de wizard), Vercel (botón secundario "Estimar impacto" en form).
- **Anti-references vinculantes** (PRODUCT.md):
  1. NO hero-metric bento para "$ gobernado" — es contexto al pie del wizard.
  2. NO paleta neón Datadog.
  3. NO cards anidadas con icon+heading+text.
  4. NO gradient text, NO glass cards, NO side-stripe accents.
- **Tokens y primitives** (DESIGN.md): solo `bg-card`, `ring-foreground/10`, `border-input`, `primary`, `muted-foreground`, `foreground`, `tabular-nums`. Reusar `Card`, `Button` (`default`/`outline`/`ghost`/`link`), `Input`, `Label`. NO introducir tokens nuevos.

## 4. Scope

- **Fidelity:** production-ready, deploy a `finance.ti724.com` válido.
- **Breadth:** 4 archivos editados, 2 archivos nuevos (1 query module + 1 API route), 2 endpoints nuevos.
- **Branch:** `feat/tag-quality-sprint-2-5`. Push only; no merge a main. PR queda como review-pending en GitHub.
- **Out of scope:** todo lo listado en §8 (Anti-Goals).

## 5. Content Requirements + Layout — por hallazgo

### 5.1 M17 — CTA "Anclar como canónica" en Explorer

**Files affected:**

- `/Users/juanperez/FinAiOps/apps/web/src/app/(dashboard)/tag-quality/coverage/_components/by-tag-view.tsx` — agregar Button en `NonContractCard` (línea ~189-207).
- `/Users/juanperez/FinAiOps/apps/web/src/components/tag-quality/contract-wizard.tsx` — leer `?prefill=` con `useSearchParams()`, agregar key si falta, scroll-to-key + highlight 2 s si ya existe.

**APIs nuevas:** ninguna.

**Queries nuevas:** ninguna.

**Strings UI (copy exacto, español neutro, sin voseo):**

| Lugar                      | Copy                                  |
| -------------------------- | ------------------------------------- |
| Botón en `NonContractCard` | `Anclar como canónica en el contrato` |

**Layout de `NonContractCard`** (apps/web/src/app/(dashboard)/tag-quality/coverage/\_components/by-tag-view.tsx:189-207, después del `<CoverageNumber />`):

```tsx
{
  hasContract && m.costMonth >= 1 && (
    <div className="mt-3">
      <Link
        href={`/tag-quality/contract/edit?prefill=${encodeURIComponent(m.key)}`}
        className={buttonVariants({ variant: 'default', size: 'sm' })}
      >
        Anclar como canónica en el contrato
      </Link>
    </div>
  );
}
```

`buttonVariants` ya está exportado en `@/components/ui/button`. `Link` de `next/link`. NO usar `<Button asChild>` para evitar la prop drilling; mantener consistencia con el patrón ya usado en `/tag-quality/contract/page.tsx:99-104` ("Reabrir contrato").

**State machine en `ContractWizard` para prefill:**

```
idle (mount) → readPrefill → {found-in-state | not-in-state} → {scrollToKey+highlight | addKey}
```

Implementación dentro de `ContractWizard`:

1. Importar `useSearchParams` de `next/navigation`.
2. Agregar `useRef<HTMLDivElement[]>([])` con refs por cada Card de key (`keyCardRefs.current[idx] = el`).
3. Nuevo `useState<string | null>(highlightedKeyName)` para el highlight.
4. `useEffect(() => { if (appliedRef.current) return; ... }, [])` — corre una sola vez al mount. Flow:
   - `const prefill = searchParams.get('prefill')`.
   - Si `prefill === null` → return.
   - Si `!TAG_KEY_SAFE_RE.test(prefill)` (regex ya en `@/lib/tag-quality/tag-key-safe`) → `appliedRef.current = true`; return silencioso (no crash, no toast).
   - Si `usedKeyNames.has(prefill.toLowerCase())` → encontrar `idx` del key existente → `keyCardRefs.current[idx]?.scrollIntoView({ behavior: 'smooth', block: 'center' })` → `setHighlightedKeyName(prefill)` → `setTimeout(() => setHighlightedKeyName(null), 2000)`.
   - Si no está → `setKeys((prev) => [...prev, { name: prefill, isRequired: false, values: [{ name: null, isOpenSet: true }] }])` → en el render del nuevo Card, marcar `highlightedKeyName = prefill` para el efecto visual.
   - `appliedRef.current = true`.
5. Highlight visual en la Card afectada: `className={cn('px-3', highlightedKeyName === k.name && 'ring-2 ring-primary/50 transition-shadow duration-300')}`. Tras 2 s el ring se quita por re-render.

**Edge cases tipados:**

- `prefill` con chars peligrosos (`'`, `"`, `;`, `--`, espacios) → rechazado por `TAG_KEY_SAFE_RE` → wizard renderiza estado vacío sin error visible (mismo path que no-prefill).
- `prefill` con key que ya existía en el contrato vigente cargado vía `initialKeys` → scroll + highlight, NO duplica.
- `prefill` con casing distinto (`application_service` vs `Application_Service`) → comparación case-insensitive vía `usedKeyNames` (que ya lower-casea). Highlight se aplica al row existente.
- Hot reload / re-mount durante desarrollo → `appliedRef.current` previene doble-aplicación.

### 5.2 M18 — Footer híbrido "$ que vas a gobernar" en wizard

**Files affected:**

- `/Users/juanperez/FinAiOps/apps/web/src/components/tag-quality/contract-wizard.tsx` — agregar footer-block al final, con state machine `idle | computing | error | ready`.

**APIs nuevas:**

- `POST /Users/juanperez/FinAiOps/apps/web/src/app/api/tag-contract/estimate-governance/route.ts`.
  - **Auth:** `const session = await auth(); if (!session?.user) return 401`. Tenant resuelto vía `getSessionTenantId(session)`. Body NUNCA decide tenant (defense-in-depth como `/sign/route.ts:42-49`, pero acá el body no envía tenantId).
  - **Body shape:**
    ```ts
    {
      keys: Array<{ name: string; isRequired: boolean }>;
    }
    ```
  - **Validación:** rechazar si `keys` ausente o no-array → 400. Filtrar a `isRequired === true` server-side (estimación = gobernanza, opcionales no cuentan). Si la lista filtrada está vacía → responder `{ governed: 0, total, monthStartISO, monthEndISO }` (`total` se sigue computando para denominator). Cada `name` debe pasar `TAG_KEY_SAFE_RE.test(name)` → si alguno falla, 400 con mensaje `"Etiqueta con caracteres no permitidos"`.
  - **Implementation:** invoca `getGovernanceTotals({ requiredKeys: filteredNames, monthStartISO, monthEndISO })` donde `monthStartISO = dateLit(firstOfMonth())` y `monthEndISO = dateLit(firstOfNextMonthInTenantTz())` (igual que `tag-quality-metrics.ts:230-231`).
  - **Response shape:**
    ```ts
    {
      governed: number;
      total: number;
      monthStartISO: string;
      monthEndISO: string;
    }
    ```
  - **Errors:** 500 con `{ error: string }` si Fabric falla (el pool ya reintenta on-transient — memo `project_fabric_pool_elogin`).

**Queries nuevas:** ninguna — reusa `getGovernanceTotals` existente.

**Strings UI:**

| Estado                                    | Copy                                                                                                                 |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Loading (computing inicial)               | `Estimando $ que va a gobernar este mes…`                                                                            |
| Ready, contrato vacío                     | `Sin etiquetas requeridas, ningún gasto queda bajo gobierno este mes.`                                               |
| Ready, sin warning                        | `Este contrato gobernaría {fmtCurrency(governed)} de {fmtCurrency(total)} este mes — {pct}%.`                        |
| Ready, con required-sin-values            | Misma línea principal + segunda línea muted: `✱ {keysList} aún sin valores — al firmar quedará bloqueando medición.` |
| Error                                     | `No pudimos estimar el $ exacto. Mostrando aproximación de 90 días.`                                                 |
| Aproximación inicial (mientras computing) | Mismo formato `Este contrato gobernaría ~{fmtCurrency(approxGoverned)} este mes (aproximación).`                     |

**State machine** (estricto):

```
idle                       (mount, keys=[])
  → computing-debounce     (any setKeys change, timer 800 ms)
  → computing              (timer fired, fetch in flight)
  → ready                  (response 200)
  → error                  (response !ok or network)
  → computing-debounce     (cualquier setKeys posterior)
```

Implementación:

```ts
type FooterStatus = 'idle' | 'computing-debounce' | 'computing' | 'ready' | 'error';
const [footerStatus, setFooterStatus] = useState<FooterStatus>('idle');
const [footerExact, setFooterExact] = useState<{ governed: number; total: number } | null>(null);
const debounceRef = useRef<NodeJS.Timeout | null>(null);
const abortRef = useRef<AbortController | null>(null);
```

- Cada cambio en `keys` (effect con dep `[keys]`): cancelar debounce previo + abort fetch previo, setear `footerStatus='computing-debounce'`, schedule `setTimeout(triggerFetch, 800)`.
- `triggerFetch`: si `keys.length === 0` → setear `ready` con `{ governed: 0, total: lastTotal }` SIN llamar al endpoint. Si hay keys → POST con `{ keys: keys.map(k => ({ name: k.name.trim(), isRequired: k.isRequired })) }`. Filtrar empty-name client-side antes de mandar (evita 400). En éxito → `setFooterExact(data) + setFooterStatus('ready')`. En error → `setFooterStatus('error')` sin tocar `footerExact` (la aproximación previa se sigue mostrando).
- **Aproximación instantánea (siempre disponible mientras hay `detected`):** computada en render como derivado puro:
  ```ts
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
  ```
  Esto se muestra durante `computing-debounce` y `computing`; cuando llega `ready`, se reemplaza por `footerExact`.
- **Warning required-sin-values:** computar `const requiredSinValues = keys.filter(k => k.isRequired && k.name.trim() !== '' && !k.values.some(v => v.isOpenSet || (v.name ?? '').trim() !== ''))`. Si `length > 0`, mostrar segunda línea con la lista (join `, ` máximo 3, `+N más` si overflow).

**Layout del footer-block** (al final del wizard, después del botón "Firmar contrato"):

```tsx
<div className="border-foreground/10 text-muted-foreground mt-4 border-t pt-4 text-sm">
  <p>
    {footerStatus === 'ready' && footerExact ? (
      <>
        Este contrato gobernaría{' '}
        <span className="text-foreground font-medium tabular-nums">
          {fmtCurrency(footerExact.governed)}
        </span>{' '}
        de <span className="tabular-nums">{fmtCurrency(footerExact.total)}</span> este mes —{' '}
        <span className="text-foreground font-medium">{pct}%</span>.
      </>
    ) : footerStatus === 'idle' || keys.length === 0 ? (
      <>Sin etiquetas requeridas, ningún gasto queda bajo gobierno este mes.</>
    ) : footerStatus === 'error' ? (
      <>
        No pudimos estimar el $ exacto. Mostrando aproximación de 90 días:{' '}
        <span className="text-foreground tabular-nums">~{fmtCurrency(approxGoverned)}</span>.
      </>
    ) : (
      <>
        Este contrato gobernaría{' '}
        <span className="text-foreground tabular-nums">~{fmtCurrency(approxGoverned)}</span> este
        mes (aproximación). <span className="text-xs">Estimando…</span>
      </>
    )}
  </p>
  {requiredSinValues.length > 0 && footerStatus === 'ready' && (
    <p className="mt-1 text-xs">
      ✱{' '}
      {requiredSinValues
        .slice(0, 3)
        .map((k) => k.name)
        .join(', ')}
      {requiredSinValues.length > 3 ? ` y ${requiredSinValues.length - 3} más` : ''} aún sin valores
      — al firmar quedará bloqueando medición.
    </p>
  )}
</div>
```

**Edge cases tipados:**

- `detected` aún cargando (`detectedStatus === 'loading'`) → `approxGoverned = 0`. Footer muestra `Estimando…` desde el primer cambio.
- `detected` falló (`detectedStatus === 'error'`) → `approxGoverned = 0`. La cifra exacta del endpoint igualmente cubre cuando llegue.
- `keys.length === 0` → cortocircuito: footer dice "Sin etiquetas requeridas…" sin disparar fetch.
- Cliente teclea rápido en `<Input>` de key-name → cada keystroke dispara `setKeys`, pero debounce 800 ms colapsa todo en una sola request al final.
- Endpoint devuelve 500 → footer mantiene la última cifra exacta válida (si la había) o muestra aproximación. Nunca queda en blanco.
- Endpoint devuelve `governed: 0, total: 0` (sin data en el mes, ej. día 1 a las 00:00 UTC) → mostrar `0% de $0 este mes` (no romper división).
- Abort de fetch (cliente cambió antes de que llegara la response) → se ignora la response abortada.
- Required-sin-values (Q-M18-B = optimista): el endpoint usa `getGovernanceTotals` que ya cuenta required como AND-presencia; la cifra exacta es optimista por construcción (asume que las keys EXISTEN como required en el catálogo, aunque no tengan values). El warning muted comunica esa asunción al cliente.

### 5.3 M19 — Counterfactual "$ que esta excepción deja sin gobernar"

**Files affected:**

- `/Users/juanperez/FinAiOps/apps/web/src/lib/fabric/queries/tag-governance.ts` — agregar `buildOverrideCounterfactualQuery` + `getOverrideCounterfactual`.
- `/Users/juanperez/FinAiOps/apps/web/src/components/tag-quality/sub-override-form.tsx` — agregar botón "Estimar impacto" + línea de resultado.
- `/Users/juanperez/FinAiOps/apps/web/src/app/(dashboard)/tag-quality/contract/page.tsx` — precomputar deltas server-side en `Promise.all` y mostrar sufijo por `<li>`.

**APIs nuevas:**

- `POST /Users/juanperez/FinAiOps/apps/web/src/app/api/tag-contract/override-impact/route.ts`.
  - **Auth:** `const session = await auth(); if (!session?.user) return 401`. Tenant vía `getSessionTenantId(session)`. Tenant guard delegado al servicio del contrato (la key target debe existir en el contrato del tenant; si no, 400 con "key no existe en contrato").
  - **Body shape:**
    ```ts
    {
      subAccountId: string;
      exemptKey: string;
    }
    ```
  - **Validación:** ambos requeridos (400 si falta). `exemptKey` debe pasar `TAG_KEY_SAFE_RE`. `subAccountId` no se interpola en SQL crudo — pasa por `escapeSqlString` dentro del query builder (igual que en `getGovernanceTotals`).
  - **Lógica:** cargar contrato activo del tenant via `getActiveContract(tenantId)`. Si no hay contrato → 400 `"sin contrato activo"`. Identificar `otherRequiredKeys = contract.keys.filter(k => k.isRequired && k.name !== exemptKey).map(k => k.name)`. Validar que `exemptKey` esté en `contract.keys` y sea `isRequired === true` (si no, 400 con mensaje del servicio). Computar `monthStartISO` / `monthEndISO` igual que M18. Llamar a `getOverrideCounterfactual({ subAccountId, exemptKey, otherRequiredKeys, monthStartISO, monthEndISO })`.
  - **Response shape:**
    ```ts
    {
      delta: number; // $ que se deja de gobernar este mes por esta excepción
      monthStartISO: string;
      monthEndISO: string;
    }
    ```

**Queries nuevas en `lib/fabric/queries/tag-governance.ts`:**

```ts
export interface OverrideCounterfactualArgs {
  subAccountId: string;
  exemptKey: string;
  otherRequiredKeys: string[];
  monthStartISO: string;
  monthEndISO: string;
}

export function buildOverrideCounterfactualQuery(args: OverrideCounterfactualArgs): string;

export async function getOverrideCounterfactual(args: OverrideCounterfactualArgs): Promise<number>;
```

**SQL shape (Q-M19-A = ESTRICTA = "todas las otras required presentes AND la target ausente"):**

```sql
SELECT
  SUM(CASE
    WHEN <isKeyPresentNonEmptyExpr(exemptKey) negada> AND (<AND-join de isKeyPresentNonEmptyExpr de cada otherRequiredKey>)
    THEN BilledCost ELSE 0
  END) AS delta
FROM silver_focus_cost s
WHERE s.ChargePeriodStart >= '{monthStartISO}' AND s.ChargePeriodStart < '{monthEndISO}'
  AND s.SubAccountId = '{escapeSqlString(subAccountId)}'
```

Detalles concretos:

- Negar presencia con `NOT (${isKeyPresentNonEmptyExpr(exemptKey)})` — paréntesis OBLIGATORIOS (evitar bug histórico T-SQL del memo `feedback_tsql_boolean_literals`).
- Si `otherRequiredKeys.length === 0`: la condición se reduce a `NOT (presencia exempt)` (el contrato solo tiene una required y es la exceptuada).
- Si `otherRequiredKeys.length > 0`: AND-join via `.map(k => isKeyPresentNonEmptyExpr(k)).join(' AND ')`.
- `subAccountId` SIEMPRE filtrado (la excepción es por-sub).
- Validar `monthStartISO` / `monthEndISO` con `ISO_DATE_RE` (mismo helper interno `validateDates` ya en el archivo).
- Validar `exemptKey` y cada `otherRequiredKey` con `isKeyPresentNonEmptyExpr(k)` (ya hace `assertTagKeySafe` por dentro).

Implementación equivalente al patrón existente de `buildGovernanceTotalsQuery` (tag-governance.ts:28-54). El return de `getOverrideCounterfactual` es `Number(rows[0]?.delta) || 0`.

**Strings UI:**

| Lugar                                                          | Estado             | Copy                                                                                                 |
| -------------------------------------------------------------- | ------------------ | ---------------------------------------------------------------------------------------------------- |
| `SubOverrideForm`, botón nuevo (Q-M19-B = explícito)           | idle               | `Estimar impacto`                                                                                    |
| `SubOverrideForm`, botón                                       | loading            | `Estimando…`                                                                                         |
| `SubOverrideForm`, resultado (delta > 0)                       | ready              | `Si exceptúa esta etiqueta para esta suscripción, dejará de gobernar {fmtCurrency(delta)} este mes.` |
| `SubOverrideForm`, resultado (delta === 0)                     | ready, sin impacto | `Sin impacto este mes — $0.`                                                                         |
| `SubOverrideForm`, resultado                                   | error              | `No pudimos estimar el impacto. Reintente o cree la excepción de todos modos.`                       |
| `/tag-quality/contract` lista, sufijo por `<li>` (delta > 0)   | precomputed server | `$ no-gobernado por esta excepción este mes: {fmtCurrency(delta)}`                                   |
| `/tag-quality/contract` lista, sufijo por `<li>` (delta === 0) | precomputed server | `Sin impacto este mes — $0`                                                                          |

**Layout cambios:**

- **`SubOverrideForm`** (apps/web/src/components/tag-quality/sub-override-form.tsx): después del `<Input notes>` (línea 117), antes del `{error && ...}` block. Agregar:

  ```tsx
  const [impactStatus, setImpactStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [impactDelta, setImpactDelta] = useState<number | null>(null);

  // Reset al cambiar sub o key (sin auto-fetch)
  useEffect(() => {
    setImpactStatus('idle');
    setImpactDelta(null);
  }, [subAccountId, keyName]);

  async function estimateImpact() {
    setImpactStatus('loading');
    try {
      const res = await fetch('/api/tag-contract/override-impact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subAccountId, exemptKey: keyName }),
      });
      if (!res.ok) throw new Error('failed');
      const data = (await res.json()) as { delta: number };
      setImpactDelta(data.delta);
      setImpactStatus('ready');
    } catch {
      setImpactStatus('error');
    }
  }
  ```

  Render del bloque (entre Input notes y `{error && ...}`):

  ```tsx
  <div className="space-y-1.5">
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={!subAccountId || !keyName || impactStatus === 'loading'}
      onClick={estimateImpact}
    >
      {impactStatus === 'loading' ? 'Estimando…' : 'Estimar impacto'}
    </Button>
    {impactStatus === 'ready' && impactDelta !== null && (
      <p className="text-muted-foreground text-xs tabular-nums">
        {impactDelta > 0
          ? `Si exceptúa esta etiqueta para esta suscripción, dejará de gobernar ${fmtCurrency(impactDelta)} este mes.`
          : 'Sin impacto este mes — $0.'}
      </p>
    )}
    {impactStatus === 'error' && (
      <p className="text-muted-foreground text-xs">
        No pudimos estimar el impacto. Reintente o cree la excepción de todos modos.
      </p>
    )}
  </div>
  ```

  `fmtCurrency` local: `new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n)`.

- **`/tag-quality/contract` page** (apps/web/src/app/(dashboard)/tag-quality/contract/page.tsx): en el `Promise.all` (línea 40), agregar precómputo del delta por excepción cuando hay contrato:

  ```ts
  const overrideDeltas = contract
    ? await Promise.all(
        contract.subOverrides.map((o) =>
          getOverrideCounterfactual({
            subAccountId: o.subAccountId,
            exemptKey: o.keyName,
            otherRequiredKeys: contract.keys
              .filter((k) => k.isRequired && k.name !== o.keyName)
              .map((k) => k.name),
            monthStartISO: dateLit(firstOfMonth()),
            monthEndISO: dateLit(firstOfNextMonthInTenantTz()),
          }),
        ),
      )
    : [];
  ```

  Esto suma N queries Fabric en serie (N = número de excepciones). Para N ≤ 10 está aceptable (cada query ~200-500 ms; total ≤ 5 s). Si N crece, se moverá a un único GROUP BY en otra iteración (out-of-scope acá).

  Modificar el `<li>` (línea 181-185):

  ```tsx
  {
    contract.subOverrides.map((o, i) => (
      <li key={i} className="space-y-0.5">
        <div>
          <strong title={o.subAccountId}>{subDisplay(o.subAccountId)}</strong>:{' '}
          <code>{o.keyName}</code> exceptuada
          {o.notes && ` — ${o.notes}`}
        </div>
        <div className="text-muted-foreground text-xs tabular-nums">
          {overrideDeltas[i] > 0
            ? `$ no-gobernado por esta excepción este mes: ${fmtCurrency(overrideDeltas[i], currency)}`
            : 'Sin impacto este mes — $0'}
        </div>
      </li>
    ));
  }
  ```

**Edge cases tipados:**

- Sub sin gasto en el mes → todas las CASE WHEN son falsas → `SUM = NULL` → `Number(null) || 0` → muestra "Sin impacto este mes — $0".
- Contrato con solo 1 required (la exceptuada) → `otherRequiredKeys = []` → query reduce a "esta sub tiene gasto donde la target está ausente" (la AND vacía colapsa al solo NOT).
- `exemptKey` no existe en el contrato → API responde 400 antes de tocar SQL.
- `exemptKey` existe pero NO es `isRequired` → 400 (consistente con `/sub-override` POST que ya rechaza).
- Excepción persistida con key que después se quitó del contrato (drift histórico) → `getOverrideCounterfactual` igualmente computa el delta usando la key actualmente exceptuada; no falla. El sufijo se muestra normal.
- Más de 10 excepciones → serializing latency notable pero acceptable. Out-of-scope para Sprint 2.5.
- Fabric pool transient error → `fabricQuery` reintenta (memo `project_fabric_pool_elogin`). Si el segundo intento falla, el `Promise.all` falla y la página entera reza con redirect a error boundary; ese path ya está cubierto por el handling existente de `getTagQualityMetrics`.

## 6. Validation Gate (obligatorio antes de commit)

Desde `/Users/juanperez/FinAiOps/apps/web`:

```bash
pnpm typecheck && pnpm lint && pnpm test && pnpm build
```

Con timeout 600000 ms en la build de Next 16 (memo `feedback_next16_build_check`). Verde requerido. Tests guard que deben seguir pasando:

- `apps/web/tests/unit/copy-no-voseo.test.ts` — sin voseo argentino.
- `apps/web/tests/unit/copy-no-anglicismos.test.ts` — sin "key"/"value" sueltos fuera de whitelist.
- Tests unit nuevos (mínimo):
  - `apps/web/tests/unit/tag-governance.test.ts` (o archivo equivalente) — `buildOverrideCounterfactualQuery` con `otherRequiredKeys.length === 0`, con N > 0, snapshot del SQL.
  - `apps/web/tests/unit/contract-wizard-prefill.test.tsx` — wizard rinde con `?prefill=` válido / con chars peligrosos (silent ignore) / con key ya en `initialKeys` (no duplica).

## 7. Anti-Goals (qué NO tocar)

- NO hero-metric bento para el $ del wizard. Footer muted bajo el form.
- NO neón / glass / gradient / side-stripe.
- NO mover la decisión de firmar a un solo step — sigue siendo wizard multi-key.
- NO gráficas en Sprint 2.5 — todos los $ son numéricos en línea.
- NO remediación de tags ("escribir Azure CLI", deep-links a Azure Portal). Eso es tag-curator externo (memo `project_tag_curator_external_product`).
- NO gobernanza temporal (recordatorios de re-firma, ciclos, expiraciones). Eso vendrá del MCP de FinOps externo (memo `project_finops_mcp_integration_scope`).
- NO refactor de `getGovernanceTotals`. Reusar tal cual.
- NO mergear a main. Solo push branch + abrir PR (review en GitHub).
- NO introducir nuevos tokens, paletas, primitives o variantes de Button.
- NO tocar archivos fuera del scope listado en §5.
- NO usar `bg-amber-*`, `text-red-*`, `bg-blue-*`, `bg-slate-*`. El warning del wizard es `text-muted-foreground` + prefijo `✱`.

## 8. Asserts decididos (las 11 decisiones del usuario, no-cuestionables)

- **A-M17-A:** El CTA "Anclar como canónica" aparece SIEMPRE que (a) `hasContract === true` Y (b) la etiqueta es NonContract Y (c) `m.costMonth ≥ 1`. Sin umbral porcentual ni top-N. Sin contrato firmado, NO se renderiza (Q-M17-B = solo con contrato; el banner amber existente ya empuja al flujo "Firmar contrato →").
- **A-M17-B:** Sin contrato, el flujo es Firmar primero. El CTA NO aparece.
- **A-M17-C:** Si la key del `?prefill=` ya está en el wizard (en `usedKeyNames`, case-insensitive), el wizard hace **scroll-to-key + highlight visual de 2 s**. Sin toast, sin modal, sin no-op silencioso.
- **A-M18-A:** Arquitectura **HÍBRIDA**. Aproximación instantánea client-side con `detected.total_cost` (90 d) usando `Math.min(...required.map(d => d.total_cost))` + reemplazo con server query exacto del **mes vigente** vía POST `/api/tag-contract/estimate-governance`, con debouncing **800 ms**.
- **A-M18-B:** Semántica **OPTIMISTA**. Required-sin-values se cuentan como si los valores ya estuvieran ahí. Se muestra nota muted `✱ {keys} aún sin valores — al firmar quedará bloqueando medición.`
- **A-M18-C:** Ventana del footer = **mes vigente**. Consistente con el resto del producto (`/contract` HeroStrip usa mes vigente). No 90 d.
- **A-M19-A:** Fórmula counterfactual **ESTRICTA**: `recurso tiene TODAS las otras required-keys-presentes AND la target-key AUSENTE en este sub`. Filtrado por `SubAccountId`.
- **A-M19-B:** Botón **"Estimar impacto" explícito** en `SubOverrideForm`. No live debounce — la query es pesada y el cliente no la dispara hasta confirmar visualmente sub + key.
- **A-M19-C:** Ventana = **mes vigente**. Consistente con M18 y con el HeroStrip de `/contract`.
- **A-M19-D:** Excepciones sin impacto (delta = 0) → mostrar **"Sin impacto este mes — $0"** en `text-muted-foreground text-xs`. NO esconder la línea (el cliente quiere ver que la herramienta calculó y confirmó "no afecta").
- **A-cross-A:** Sprint 2.5 es el siguiente sprint, terminar el audit. Después de mergear (en una sesión separada, NO ahora) → audit cerrado.

## 9. Files-to-touch (resumen ejecutivo)

Editados:

- `/Users/juanperez/FinAiOps/apps/web/src/app/(dashboard)/tag-quality/coverage/_components/by-tag-view.tsx`
- `/Users/juanperez/FinAiOps/apps/web/src/components/tag-quality/contract-wizard.tsx`
- `/Users/juanperez/FinAiOps/apps/web/src/components/tag-quality/sub-override-form.tsx`
- `/Users/juanperez/FinAiOps/apps/web/src/app/(dashboard)/tag-quality/contract/page.tsx`
- `/Users/juanperez/FinAiOps/apps/web/src/lib/fabric/queries/tag-governance.ts`

Nuevos:

- `/Users/juanperez/FinAiOps/apps/web/src/app/api/tag-contract/estimate-governance/route.ts`
- `/Users/juanperez/FinAiOps/apps/web/src/app/api/tag-contract/override-impact/route.ts`

Tests nuevos:

- `/Users/juanperez/FinAiOps/apps/web/tests/unit/tag-governance-counterfactual.test.ts`
- `/Users/juanperez/FinAiOps/apps/web/tests/unit/contract-wizard-prefill.test.tsx`

## 10. Status

Ready-to-build. Sin preguntas abiertas. Próximo paso: agente craft abre worktree en `feat/tag-quality-sprint-2-5` (memo `feedback_worktree_baseref_local_commits_lost` — push antes de crear worktree), implementa por hallazgo en este orden (M17 → M18 → M19, dependencias ascendentes en `tag-governance.ts`), corre validation gate, commit con footer `Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>`, push, abre PR.
