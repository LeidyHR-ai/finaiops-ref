# Tag Analytics — Sprint 6 Design Spec (M24 + M25 + M26 + M28 + M29 + B2 loading/empty/error)

**Fecha:** 2026-06-06
**Origen:** Auditoría Tag Analytics 2026-06-06, cluster Sprint 6: estados loading/empty/error que confunden o mienten al usuario.
**Framework:** /impeccable shape (sexta iteración en esta sesión).
**Status:** Brief aprobado por usuario; spec listo para handoff a `/impeccable craft`.

---

## 1. Feature Summary

Sprint 6 endurece los estados transitorios de Tag Analytics. Hoy hay cuatro patrones rotos: (a) el dropdown de cobertura presenta `Cargando…` como opción seleccionable y confunde "cargando", "fetch falló" y "no hay tags" en el mismo path, (b) el wizard de contrato miente "No se detectaron etiquetas" cuando el fetch fallás silenciosamente, (c) `EvolutionView` renderiza un Card de 288px con ejes vacíos cuando no hay series visibles, (d) los toggles de granularidad/rango/etiqueta/modo en `?view=evolution` cambian al instante pero los datos llegan vía RSC roundtrip — race condition visible y clickable. Sprint 6 separa estado, agrega empty state explícito en la línea de tiempo, y usa `useTransition()` para opacar/deshabilitar controles mientras la nueva data carga. Cierra además B2 (edge case de URL crafted con `selectedKey` huérfano: `getSingleKeyCoverage` tira validation error y `by-tag-view` queda muteado sin explicar).

## 2. Primary User Action

Sin cambio operacional. La diferencia es de honestidad y feedback: el usuario ve qué está pasando (cargando, falló, vacío) en vez de ver un select roto, un mensaje mentiroso, un cuadro vacío con ejes, o un toggle que cambia visualmente sin reflejar la data.

## 3. Design Direction

Heredado de Wave 2 + Sprints previos, sin overrides:

- **Color strategy:** Restrained. Estados de error usan `text-destructive` (no rojo nuevo), estados loading usan `text-muted-foreground` + `opacity-60`, empty usan `text-muted-foreground`.
- **Tokens:** `bg-muted/40` para skeleton, `ring-foreground/10` heredado del Card primitive, sin paletas neón.
- **Idioma:** español neutro impersonal, sin voseo, sin anglicismos no-whitelist.

## 4. Scope

- **Fidelity:** production-ready.
- **Breadth:** 4 archivos modificados, 1 test guard nuevo opcional.
  - `apps/web/src/components/tag-quality/coverage-key-dropdown.tsx` (M24)
  - `apps/web/src/components/tag-quality/contract-wizard.tsx` (M25)
  - `apps/web/src/app/(dashboard)/tag-quality/coverage/_components/evolution-view.tsx` (M26 + M29)
  - `apps/web/src/app/(dashboard)/tag-quality/coverage/_components/by-tag-view.tsx` (B2)
- **Interactivity:** state machines explícitas, `useTransition`, empty branches; nada de Suspense/streaming.
- **Time intent:** branch `feat/tag-quality-sprint-6-loading-empty-error` + validate-before-commit. NO merge a main.

## 5. Layout Strategy

**Unchanged.** Sin nuevos layouts ni componentes globales. Solo refinamiento dentro de cards existentes.

## 6. Key States

### 6.1 `coverage-key-dropdown.tsx` — M24

State machine explícita: `useState<'loading' | 'error' | 'ready'>('loading')`.

| Estado    | Render                                                                                                                                                                                                                                                                  |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `loading` | `<select disabled>` con `opacity-60` + única `<option>` no-seleccionable `Detectando etiquetas…` (estática, sin animación). Sin spinner — el `disabled` ya comunica que no se puede interactuar.                                                                        |
| `error`   | Texto debajo del label (en lugar del select): `No pudimos detectar etiquetas.` + `<Button variant="link" size="xs" className="px-0" onClick={retry}>Reintentar</Button>`. El select NO se renderiza; el espacio reservado vertical es similar para evitar layout shift. |
| `ready`   | Render actual (opciones agrupadas por `Canónicas del contrato` + `Otras detectadas`).                                                                                                                                                                                   |

Implementación:

- `useState<Status>('loading')` además del existente `useState<DetectedTag[]>([])`.
- En `.then`: `setStatus('ready')`. En `.catch`: `setStatus('error')`. Mantener guard `cancelled`.
- Extraer fetch a función nombrada `loadDetected` (en useEffect + handler de retry).
- Retry handler: `() => { setStatus('loading'); loadDetected(); }`.
- El branch existente `{!hasContract && detected.length === 0 && <option value="">Cargando…</option>}` desaparece — ese branch confundía loading/empty/ready-sin-contrato y ahora cada estado tiene su rama.
- Cuando `ready && detected.length === 0 && !hasContract`: render del select con única opción `<option value="">Sin etiquetas detectadas</option>` (no es un error, es un estado válido del dataset). El select queda enabled pero sin opciones para elegir más allá del placeholder.

### 6.2 `contract-wizard.tsx` — M25

State machine explícita: `useState<'loading' | 'error' | 'ready'>('loading')` reemplazando el actual `loadingDetected` boolean.

| Estado                              | Render dentro del Card "Tags detectados en los datos del tenant"                                                                                                                                                                                                                                                                     |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `loading`                           | `<p className="text-muted-foreground mt-2 text-xs">Detectando etiquetas…</p>` (copy actualizado — más específico que `Cargando…`).                                                                                                                                                                                                   |
| `error`                             | `<p className="text-muted-foreground mt-2 text-xs">No pudimos detectar etiquetas. <Button variant="link" size="xs" className="px-0" onClick={retry}>Reintentar</Button> o agregue etiquetas manualmente con <strong>+ Agregar etiqueta</strong>.</p>`. El path manual sigue habilitado — el fetch es enriquecimiento, no bloqueante. |
| `ready` con `detected.length === 0` | Copy actual: `No se detectaron etiquetas en los datos. Empiece desde cero con "+ Agregar etiqueta".` Sin cambio — ya es honesto cuando el fetch sí tuvo éxito.                                                                                                                                                                       |
| `ready` con detected                | Lista actual.                                                                                                                                                                                                                                                                                                                        |

Implementación:

- Reemplazar `useState<boolean>(true)` por `useState<Status>('loading')`.
- En `.then`: `setStatus('ready')` + `setDetected(...)`.
- En `.catch`: `setStatus('error')` (NO resetear `detected` — si había datos previos, los conserva; al ser estado inicial vacío, queda vacío).
- Remover el comentario "Silent fail: la lista es enriquecimiento, no bloquea el wizard" — sigue siendo verdad que no bloquea, pero ya NO es silent.
- Extraer fetch a función nombrada `loadDetected` y reutilizar en retry handler. Mantener guard `cancelled`.

### 6.3 `evolution-view.tsx` — M26 (empty state del chart)

Branch nuevo antes del Card del chart (línea ~214):

```tsx
{
  chartRows.length === 0 ? (
    <Card className="px-4 py-8">
      <div className="text-muted-foreground space-y-1 text-center text-sm">
        <p className="font-medium">No hay datos para graficar</p>
        <p className="text-xs">
          {hasContract
            ? 'El contrato vigente no tiene etiquetas requeridas con valores usables, o el rango seleccionado no tiene actividad. Ajuste granularidad o rango.'
            : 'No hay actividad en el rango seleccionado para esta etiqueta. Ajuste granularidad o rango.'}
        </p>
      </div>
    </Card>
  ) : (
    <Card className="px-4">
      <div className="h-72 w-full">
        <ResponsiveContainer>{/* … existing chart … */}</ResponsiveContainer>
      </div>
    </Card>
  );
}
```

Notas:

- Empty state usa el mismo Card primitive (`rounded-xl + ring-1 + bg-card`), heredando consistencia visual. Variante `py-8` para alto agradable sin replicar 288px de cuadro vacío.
- Copy diferencia con/sin contrato porque la causa raíz es distinta: contrato sin keys usables (sentinel `__empty__` filtrado) vs. rango sin actividad.
- Los KPI tiles (`kpisAgg` / `kpisPerSub`) NO se renderizan tampoco cuando `chartRows.length === 0` — gating implícito: ya hoy `result.kpisAgg` viene `null` cuando no hay series. Verificar en craft.

### 6.4 `evolution-view.tsx` — M29 (pending state en controles)

Patrón `useTransition`:

```tsx
import { useTransition } from 'react';
// ...
const [isPending, startTransition] = useTransition();
const [params, setParams] = useQueryStates(/* ... */);

function update<K extends keyof typeof params>(patch: Partial<typeof params>) {
  startTransition(() => {
    setParams(patch);
  });
}
```

Reemplazar las 4 invocaciones inline:

- `onClick={() => setParams({ gran: g.value })}` → `onClick={() => update({ gran: g.value })}`
- `onClick={() => setParams({ range: r.value })}` → `onClick={() => update({ range: r.value })}`
- `onClick={() => setParams({ mode: 'agg' })}` y `'per-sub'` → `update(...)`

Aplicar visual cuando `isPending`:

- Wrapper del Card de controles: `<Card className={`px-4 ${isPending ? 'opacity-60 pointer-events-none' : ''}`}>`. `pointer-events-none` evita doble-click durante el roundtrip; `opacity-60` lo comunica.
- `aria-busy={isPending}` en el wrapper de controles para accesibilidad.

Para el dropdown `<CoverageKeyDropdown>` (que vive en este card y dispara setParams vía nuqs internamente): basta con que esté dentro del wrapper `pointer-events-none` para que no acepte cambios mientras pending. NO se duplica `useTransition` dentro del dropdown — el dropdown ya empuja vía nuqs (shallow:false) y el isPending del padre cubre el feedback visual cuando el `useQueryStates` del dropdown corre fuera del transition. Limitación honesta: el primer click sobre el dropdown dispara un RSC sin transition (el dropdown no lo sabe), pero el isPending del padre lo detecta mediante el cambio de URL en el siguiente render — aceptable para Sprint 6, polish queda para sprint posterior si molesta.

> **Nota Next 16:** `useTransition` + `setParams` con `shallow:false` es el patrón canónico para que el RSC roundtrip respete `isPending` — confirmado en `node_modules/next/dist/docs/...` (verificar en craft).

### 6.5 `by-tag-view.tsx` — B2 (selectedKey huérfano)

En `page.tsx` `ExplorerEntry`, el `try { getSingleKeyCoverage }` ya catches validation error → `nonContractMetric = null`. El problema: cuando llega a `ByTagView` con `selectedKey="foo"`, `contractFound = null` (porque no está en contractKeys), `nonContractMetric = null` (porque getSingleKeyCoverage falló), y el componente entra en un limbo donde:

- `showNonContract` es `false` (porque `nonContractMetric` es null).
- La pill grande muestra `Cobertura de la etiqueta foo` con números de `nonContractMetric ?? 0` (todo cero).
- Se ve "Seleccione una etiqueta del dropdown para ver detalle." NO — esa condición es `!selectedKey`, y `selectedKey` sí existe. Entonces NO sale ese hint.
- Quedan los Card de drill-down completamente ausentes sin explicación.

Branch nuevo después del dropdown, antes de los detail cards:

```tsx
const isOrphanKey = !!(selectedKey && !contractFound && !nonContractMetric);

// (después del dropdown, antes de `{!selectedKey && ...}`)
{
  isOrphanKey ? (
    <Card className="px-4 py-6">
      <p className="text-sm font-medium">No tenemos datos para {selectedKey} este mes.</p>
      <p className="text-muted-foreground mt-1 text-xs">
        La etiqueta no aparece en el contrato vigente ni en el catálogo de etiquetas detectadas del
        mes. Verifique que el nombre esté bien escrito o seleccione otra del dropdown.
      </p>
    </Card>
  ) : null;
}
```

Ajustes a la pill grande cuando `isOrphanKey`:

- `pillCovered`, `pillNotCovered`, `pillPct`: actualmente `nonContractMetric?.costMonth ?? 0` produce 0/0/null. Eso es honesto pero engañoso porque la pill grita "0 cubierto, 0 sin cubrir" — el usuario puede leerlo como "no hay gasto" en vez de "no hay datos para esa key". Cuando `isOrphanKey === true` y NO hay contrato, ocultar la pill: la pill solo tiene sentido con contrato (governance) o con una key resolvible. Cuando hay contrato, la pill ya muestra el agregado del contrato (no depende de selectedKey) — la rama orphan queda solo en los detail cards.

Pseudo-código de gating:

```tsx
const showPill = hasContract || (selectedKey && (contractFound || nonContractMetric));
// ...
{showPill && (
  <Card className="px-6">
    <CoverageNumber {/* ... */} />
  </Card>
)}
```

Esto preserva todo el comportamiento existente y solo apaga la pill en el edge case orphan-sin-contrato.

### 6.6 M28 — verificación residual

Auditoría de los handlers `.catch` en `apps/web/src/components/tag-quality/`:

- `contract-wizard.tsx:169` → `'No pudimos firmar el contrato. Reintente.'` ✓
- `sub-override-form.tsx:50` → `'No pudimos crear la excepción. Reintente.'` ✓

No quedan strings `"error"` literales como fallback en estos paths. M28 **ya cerrado colateralmente en Sprint 3.1** — sin trabajo nuevo en Sprint 6. Documentar en el commit message + en notes del PR como confirmación.

## 7. Interaction Model

| Acción                                              | Antes                                                                                              | Después (Sprint 6)                                                                                                          |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Open `/coverage` con `?key=foo` (key inexistente)   | Pill muestra `Cobertura de la etiqueta foo` con `$0` cubierto y sin detail cards. Sin explicación. | Pill oculta (sin contrato). Card `No tenemos datos para foo este mes.` con guía para corregir.                              |
| Fetch `/api/tag-contract/detected-tags` falla (red) | Dropdown: `<option>Cargando…</option>` perpetuo. Wizard: `No se detectaron etiquetas` (mentira).   | Dropdown: `No pudimos detectar etiquetas` + Reintentar. Wizard: mismo mensaje + Reintentar + path manual habilitado.        |
| Click rápido en granularidad mientras carga la data | Toggle visual cambia, data anterior persiste, segundo click puede racear.                          | Wrapper con `opacity-60 pointer-events-none` durante isPending. Un solo click va; los siguientes se ignoran hasta resolver. |
| Cambio a rango con cero actividad                   | Card de 288px con ejes vacíos, sin explicación.                                                    | Empty state Card con copy explicativo por hasContract vs. exploratorio.                                                     |

## 8. Content Requirements

Todo el copy en español neutro, sin voseo, sin anglicismos no-whitelist:

| Componente            | Estado                   | Copy                                                                                                                                                                                                                           |
| --------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| coverage-key-dropdown | loading                  | `Detectando etiquetas…` (option label, no seleccionable)                                                                                                                                                                       |
| coverage-key-dropdown | error                    | `No pudimos detectar etiquetas.` + botón link `Reintentar`                                                                                                                                                                     |
| coverage-key-dropdown | ready vacío sin contrato | `Sin etiquetas detectadas` (option label)                                                                                                                                                                                      |
| contract-wizard       | loading                  | `Detectando etiquetas…`                                                                                                                                                                                                        |
| contract-wizard       | error                    | `No pudimos detectar etiquetas. Reintentar o agregue etiquetas manualmente con + Agregar etiqueta.`                                                                                                                            |
| evolution-view        | empty con contrato       | `No hay datos para graficar` (h2) + `El contrato vigente no tiene etiquetas requeridas con valores usables, o el rango seleccionado no tiene actividad. Ajuste granularidad o rango.`                                          |
| evolution-view        | empty sin contrato       | `No hay datos para graficar` + `No hay actividad en el rango seleccionado para esta etiqueta. Ajuste granularidad o rango.`                                                                                                    |
| by-tag-view           | orphan key               | `No tenemos datos para {selectedKey} este mes.` + `La etiqueta no aparece en el contrato vigente ni en el catálogo de etiquetas detectadas del mes. Verifique que el nombre esté bien escrito o seleccione otra del dropdown.` |

Verificación contra tests guard:

- `copy-no-voseo.test.ts`: ningún "ajuste/seleccione" es voseo. "Verifique" es imperativo formal (tú/usted), no vos. ✓
- `copy-no-anglicismos.test.ts`: `dropdown` se usa solo en copy interno (`"del dropdown"`). Verificar si el test lo bloquea — si sí, reemplazar por `"de la lista desplegable"` o `"del selector"`. Decisión: el test es source of truth, ajustar copy si el test lo bloquea durante craft.

## 9. Accessibility

- Wrapper de controles en evolution-view recibe `aria-busy={isPending}`.
- Select disabled en loading-state del dropdown: el atributo `disabled` ya comunica el estado a screen readers; agregar `aria-busy="true"` durante loading para refuerzo explícito.
- Botón Reintentar: `<Button>` primitive ya provee semantics correctos.
- Empty state Cards: heading legible (`font-medium`), sin imágenes ni iconografía decorativa que requiera alt.

## 10. Performance & Edge Cases

- `useTransition` mantiene el render anterior visible hasta que el nuevo termina (Next 16 RSC behavior), eliminando flash de estado vacío durante el toggle.
- Retry handlers NO debouncing: el botón se deshabilita implícitamente porque el `setStatus('loading')` re-renderiza y oculta el botón hasta que termine. Si el retry vuelve a fallar, el usuario puede clickear de nuevo — comportamiento aceptable.
- Edge case: si el wizard se desmonta durante un fetch en curso (usuario navega antes de que termine), el guard `cancelled` impide setState post-unmount. Ya estaba bien implementado en ambos componentes; preservar.
- B2 + filtro de sub: cuando hay `?key=foo&sub=xyz` y `foo` es orphan, `getSingleKeyCoverage` corre con `subAccountId=xyz` antes de fallar. El fallback `nonContractMetric = null` no cambia. El orphan-state cubre ambos casos (con/sin sub).

## 11. Out of Scope

- NO Suspense fallbacks nuevos (anti-goal explícito; queda para sprint posterior si la página entera necesita streaming).
- NO cambios server-side (anti-goal explícito; toda la lógica está client-side).
- NO refactor del Card primitive ni del Button primitive (heredados, intactos).
- NO retry exponential backoff — un click manual es suficiente para Sprint 6.
- NO migrar `<select>` nativo de coverage-key-dropdown al Select primitive (sería más invasivo; queda para sprint dedicado).

## 12. Validation Gate

Antes del commit:

1. `pnpm --filter web typecheck`
2. `pnpm --filter web lint`
3. `pnpm --filter web test` (incluye guards de copy)
4. `pnpm --filter web build` (Next 16 build con timeout 600s)
5. Manual: ejecutar app local con `USE_FAKE_DATA=true` y verificar:
   - `/coverage` con `?key=fake_that_doesnt_exist` → orphan card
   - `/coverage?view=evolution` → toggle granularidad → ver dim+disable durante carga
   - Wizard de contrato con red bloqueada en DevTools → ver error + retry
   - Dropdown sin contrato + red bloqueada → ver error + retry

## 13. Branch & PR

- Branch: `feat/tag-quality-sprint-6-loading-empty-error`
- NO merge a main. Push branch + reportar URL al usuario.
- Commit message multi-línea con cluster M-prefix + footer `Co-Authored-By: Claude Opus 4.7 (1M context) <noreply@anthropic.com>`.

---

**Open design questions:** ninguna. Spec listo para `/impeccable craft`.
