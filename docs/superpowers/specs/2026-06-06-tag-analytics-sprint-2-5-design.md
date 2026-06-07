# Tag Analytics — Sprint 2.5 Design Spec (M17 anclar CTA, M18 live $, M19 counterfactual excepciones)

**Fecha:** 2026-06-06
**Origen:** Auditoría Tag Analytics 2026-06-06, cluster Sprint 2.5 del backlog: M17 + M18 + M19. Estos 3 hallazgos comparten un eje común — el cliente NO ve en tiempo real la consecuencia económica de las decisiones que está tomando sobre el contrato.
**Framework:** /impeccable shape — discovery-only. NO se escribe código en este sprint hasta que el usuario tome las decisiones listadas en §11.
**Status:** Brief en discovery — depende de decisiones del usuario antes de pasar a craft.

---

## 1. Feature Summary

Sprint 2.5 convierte la firma y mantenimiento del contrato en un acto consciente económicamente. Hoy el cliente:

- Descubre una etiqueta con costo alto fuera del contrato (vía dropdown en `/coverage`) y NO tiene un camino directo para anclarla — debe ir manualmente a `/contract/edit` y volver a escribir el nombre.
- Agrega/quita keys en el wizard de firma SIN ver en tiempo real cuánto $ adicional gobernaría cada cambio.
- Crea excepciones por sub en `/contract/sub-overrides` SIN ver cuánto $ deja de gobernar esa aflojada — la decisión queda a ciegas.

Sprint 2.5 cierra los tres puntos: CTA "Anclar como canónica" desde Explorer, footer live "$ gobernado" en wizard, y "$ no-gobernado por esta excepción" en lista + form de excepciones.

## 2. Primary User Action

Tres flujos, todos pre-existentes; el cambio es feedback económico en cada paso:

1. **Anclar** — Cliente explora una key no canónica de alto costo en `/coverage` → ve el botón "Anclar como canónica" en `NonContractCard` → llega a `/contract/edit` con la key pre-rellenada.
2. **Firmar con conciencia** — Cliente arma o reabre el contrato en `/contract/edit` → mientras agrega/quita/marca-requerida keys, el footer del wizard muestra en vivo "$ gobernado por este contrato (90d): $X de $Y total = Z%".
3. **Exceptuar con conciencia** — Cliente entra a `/contract/sub-overrides` para crear excepción → mientras selecciona sub + key, el form muestra "$ no-gobernado por esta excepción (mes): $W". Y en `/contract` la lista de excepciones existentes muestra ese $ por cada `<li>`.

## 3. Design Direction

Heredado de Wave 2 / Sprint 2 / Sprint 4, sin overrides task-específicos:

- **Color strategy:** Restrained — primary teal solo en CTA "Anclar como canónica" (la única acción claramente accionable nueva); footers/contadores live usan `text-muted-foreground` + `tabular-nums`.
- **Anchor references:** Stripe Dashboard (running totals en formularios), Linear (footer fijo de wizard).
- **Anti-references vinculantes:** sin hero-metric bento, sin neón, sin gradient text, sin cards anidadas. NO introducir nuevo primitivo si HeroStrip / Card / CoverageNumber / Button alcanzan.

## 4. Scope

- **Fidelity:** production-ready.
- **Breadth estimado:** 3 archivos editados, 1 archivo nuevo (helper de proyección), 0-1 endpoint API nuevo (depende de Q-M18-A y Q-M19-A). Tests: 1 unit por counterfactual, 1 por la pre-fill del CTA.
- **Time intent:** branch separada `feat/tag-quality-sprint-2-5` + validate-before-commit + push (no merge).

## 5. Layout Strategy

**Unchanged macro.** Misma jerarquía de páginas. Cambios localizados:

- `NonContractCard` (en `by-tag-view.tsx`) gana un `<Button variant="default" size="sm">` al final del bloque cuando se cumple el umbral.
- `ContractWizard` gana un footer sticky o un footer-row al final con el contador live.
- `SubOverrideForm` gana una línea informativa entre key-select y submit.
- `/contract/page.tsx` lista de excepciones gana un sufijo numérico por `<li>`.

## 6. Key States

**Por hallazgo, los estados nuevos:**

- **M17 / CTA Anclar:**
  - Default oculto: cuando `selectedKey` está vacío, es canónica del contrato, o costo < umbral.
  - Visible: NonContractKey con costMonth ≥ umbral (ver Q-M17-A).
  - Disabled durante navegación.
- **M18 / footer live wizard:**
  - Loading inicial mientras llega `/api/tag-contract/detected-tags` (ya en uso). Footer muestra "Cargando estimación…".
  - Estado vacío: 0 keys en el contrato → "0% del gasto bajo gobierno".
  - Estado normal: "Gobernaría $X de $Y (90d) — Z%".
  - Estado "all-required-have-no-values": warning sutil de que el % puede sobre-estimar (porque keys sin values aún cuentan como cubiertas) — ver Q-M18-B.
- **M19 / counterfactual excepciones:**
  - En `/contract` lista: por excepción ya persistida.
  - En `/contract/sub-overrides` form: live mientras el cliente cambia sub+key (debounced si query server).
  - Edge: sub sin gasto en el mes (delta = $0) → "Sin impacto este mes ($0)".
  - Edge: key no presente en esa sub (delta = $0 igual) → mismo mensaje.

## 7. Interaction Model

- **M17:** click del CTA navega a `/tag-quality/contract/edit?prefill=<keyname>`. `ContractWizard` lee `useSearchParams()` y al montar agrega la key al state si no está duplicada (case-insensitive con `usedKeyNames`).
- **M18:** ningún click — el footer es derivado puro del state `keys` + el set ya cargado `detected`. Recalcula en cada `setKeys`.
- **M19:** live update on change (sub-select + key-select) → fetch debounced (300ms) si va a server, instantáneo si es client-side.

## 8. Content Requirements

### 8.1 Copy nuevo (sujeto a refinement)

| Lugar                           | Copy propuesto                                                                                                     |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Botón M17 (en NonContractCard)  | `Anclar como canónica en el contrato`                                                                              |
| Footer M18 default (con keys)   | `Este contrato gobernaría {fmtCurrency(governed)} de {fmtCurrency(total)} (90 días) — {pct}%`                      |
| Footer M18 vacío                | `Sin etiquetas requeridas, ningún gasto quedaría bajo gobierno (90 días).`                                         |
| Footer M18 loading              | `Estimando $ gobernado…`                                                                                           |
| Footer M18 sobre-estima warning | `Estimación optimista: hay etiquetas requeridas sin valores aprobados — su % real podría ser menor.` (ver Q-M18-B) |
| Línea M19 en `/contract` lista  | `$ no-gobernado por esta excepción (mes): {fmtCurrency(delta)}`                                                    |
| Línea M19 form excepción        | `Si exceptúa esta etiqueta para esta suscripción, dejará de gobernar {fmtCurrency(delta)} este mes.`               |
| Línea M19 edge sin impacto      | `Sin impacto este mes ($0).`                                                                                       |

Copy en español neutro, sin voseo, sin anglicismos. Los tests guard (`copy-no-voseo.test.ts`, `copy-no-anglicismos.test.ts`) deben pasar.

### 8.2 Pre-fill del CTA

`/contract/edit?prefill=<keyname>` — el query param `prefill` lo lee `ContractWizard` al montar. La key se agrega como `{ name, isRequired: false, values: [{ name: null, isOpenSet: true }] }` (igual que `addDetectedKey`). Si ya existe en `usedKeyNames`, el wizard hace scroll/focus al row existente y NO duplica.

## 9. Componentes técnicos por hallazgo

### 9.1 M17 — CTA "Anclar como canónica"

**Lo que cambia visualmente:**

- En `NonContractCard` (archivo `apps/web/src/app/(dashboard)/tag-quality/coverage/_components/by-tag-view.tsx`, líneas 152-184), se agrega un `<Button variant="default" size="sm">` debajo del `<CoverageNumber>` cuando se cumplen las tres condiciones:
  1. Hay contrato firmado (`hasContract === true`).
  2. La key seleccionada NO está en `contractKeyNames`.
  3. `m.costMonth ≥ umbral` (Q-M17-A).
- Botón: `Anclar como canónica en el contrato`. Link wrappeado con `<Link href={...}>` Next router.

**Data layer necesario:**

- Ningún query nuevo. La data del costo ya está en `nonContractMetric.costMonth`.
- `ContractWizard` lee `useSearchParams()` (Next 16) en client-component y en `useEffect` agrega la key si no está duplicada. Importante: el `useEffect` debe correr una sola vez (deps `[]` + flag `appliedRef` para no duplicar tras hot-reload). Sanitizar el `prefill` contra el regex que ya usa la columna `tag_key` (rechazar si tiene chars peligrosos) — reutilizar `isKeyPresentNonEmptyExpr` o `sanitize` de `tag-coverage.ts` aplicable.

**Open design questions explícitas:**

- **Q-M17-A** (umbral de costo alto) — ¿Qué disparador hace aparecer el CTA?
- **Q-M17-B** (estado idle) — ¿El CTA aparece SIEMPRE para cualquier NonContractKey, o solo cuando hay contrato (hoy `hasContract === true`)? Sin contrato no tiene sentido el CTA (ya hay un link "Firmar contrato →" en el banner amber).
- **Q-M17-C** (handling de prefill duplicado) — Si el cliente clickea anclar para una key que YA estaba en el wizard (escenario raro pero posible si tenía otra pestaña), ¿solo scroll-to-key, mensaje toast, o no-op silencioso?

### 9.2 M18 — Footer live "$ gobernado" en wizard

**Lo que cambia visualmente:**

- Al final de `ContractWizard` (después del botón "Firmar contrato"), se agrega un footer-block:
  ```
  ┌────────────────────────────────────────────────────────────┐
  │ Este contrato gobernaría $X de $Y (90 días) — Z%           │
  │ {warning opcional sobre keys sin values}                   │
  └────────────────────────────────────────────────────────────┘
  ```
- Estilo: `border-t pt-3 mt-3 text-sm tabular-nums text-muted-foreground`, NO Card anidada (Card primitive ya envuelve toda la página). Cifras en `text-foreground font-medium`.

**Data layer necesario:**

- **Opción A (client-side estimation):** Usar `detected` que ya carga el wizard (`getDetectedTagKeys` lookback 90d). Limitación: `total_cost` de un tag es "$ donde ese tag está presente" — NO es trivial computar la intersección (AND lógico entre todas las required) sin SQL. Una aproximación simple: `governed ≈ min(total_cost de cada required)`. Mentira útil si las required son disjuntas; pesimista si tienen overlap alto. La página debe declarar "estimación" no "exacto" en el copy.
- **Opción B (server query):** Endpoint nuevo `POST /api/tag-contract/estimate-governance` que recibe lista de keys + flag isRequired y corre `getGovernanceTotals` para ese subset (90 días en vez de mes). Más exacto, agrega latencia + 1 query Fabric por cambio de state (debouncing recomendado 400-600ms).
- **Opción híbrida:** mostrar inmediatamente la aproximación A; disparar B en background; cuando B llega, reemplazar el número con el exacto + remover banderita "estimación".

**Open design questions explícitas:**

- **Q-M18-A** (client vs server vs híbrido) — ¿Cuál arquitectura aceptamos? Server más exacto pero más infra. Híbrido más complejo pero mejor UX.
- **Q-M18-B** (warning sobre keys-sin-values) — Si el cliente agrega una required y la deja en "Valores libres" o sin valores aún, el cálculo de governance del contrato hoy usa `hasUsableValues` para excluirlas. ¿El footer copia ese comportamiento (excluye y muestra warning), o las incluye optimistamente (proyectando que las completará)? Para wizard activo, la optimista parece más útil ("así quedaría si completás los valores"), pero requiere copy claro.
- **Q-M18-C** (ventana temporal) — Hoy `getDetectedTagKeys` usa 90 días. `getTagQualityMetrics.governance` usa el mes vigente. ¿La estimación del footer es 90d (consistente con la fuente que ya consume) o mes vigente (consistente con la cifra que verá luego en `/contract`)? Tradeoff: 90d es más estable; mes vigente puede ser engañoso día 1-3.

### 9.3 M19 — "$ no-gobernado por excepción"

**Lo que cambia visualmente:**

- En `/contract/page.tsx` lista de excepciones (líneas 173-189), cada `<li>` gana un sufijo en línea separada o como pill al final:
  ```
  TI724-SAP: Application_Service exceptuada — proyecto piloto
    $ no-gobernado por esta excepción (mes): $42,180
  ```
- En `SubOverrideForm`, entre el bloque "Justificación" y el botón Submit, una línea:
  ```
  Si exceptúa esta etiqueta para esta suscripción, dejará de gobernar $42,180 este mes.
  ```

**Data layer necesario:**

- Counterfactual: `delta = governance_total_governed_WITH_override − governance_total_governed_WITHOUT_override` (es decir, "lo que ganarías al sacar la excepción", que es lo mismo que "lo que pierdes al ponerla").
- Equivalente operacional más directo: `delta = $ del mes en esa sub donde la key target está ausente o vacía AND el resto de required están presentes` — es decir, el costo que la excepción está "salvando" de no-gobernanza.
- **Opción A:** Nueva función `getOverrideCounterfactual({ subAccountId, exemptKey, otherRequiredKeys, monthStartISO, monthEndISO }) → number` en `tag-governance.ts`. Una sola query Fabric. Para lista persistida, batch: una query por cada sub-override (acceptable hasta ~10 excepciones; más necesita un GROUP BY).
- **Opción B (derivar de existing):** Usar `governance_total` con y sin la sub, y `getKeyPresenceAmount` por key. Más calls, menos exacto. **Descartada** (más complejo, menos preciso que A).

**Open design questions explícitas:**

- **Q-M19-A** (query shape exacto) — Validar la fórmula del counterfactual: ¿es "ausente Y resto-required-presentes" o solo "ausente"? La primera es más fiel al modelo de gobernanza del contrato (AND-intersección).
- **Q-M19-B** (live vs persistido) — En el form de creación, ¿corremos query en cada change (debounced) o pedimos al cliente clickear "Estimar impacto" antes? Live es mejor UX, agrega 1 query Fabric por cada keystroke del select (negligible si hay debounce de 400ms).
- **Q-M19-C** (ventana) — ¿Mes vigente o 90d? Recomendado mes vigente (consistente con `/contract` HeroStrip y con cómo el cliente ya razona ahí). Aclarar "este mes" en el copy.
- **Q-M19-D** (excepciones sin impacto) — ¿Mostrar "Sin impacto este mes ($0)" en gris-muted, o omitir la línea entera? Recomendado mostrarla — el cliente quiere ver que la herramienta calculó y confirmó "no afecta".

## 10. Anti-Goals

- NO mover la decisión de firmar a un solo step — sigue siendo wizard multi-key.
- NO mostrar el "$ gobernado" como bento hero gigante — es contexto al pie de página, no el protagonista.
- NO introducir gráficas para Sprint 2.5 — todos los $ son numéricos en línea.
- NO meter remediación de tags ("escribir Azure CLI") — eso es tag-curator externo (memo `project_tag_curator_external_product`).
- NO meter gobernanza temporal (recordatorios de re-firma, ciclos) — eso vendrá del MCP de FinOps externo (memo `project_finops_mcp_integration_scope`).

## 11. Open Design Questions — lista para el usuario

Estas decisiones se llevan al usuario ANTES de craft. Ninguna tiene default unilateralmente aceptable.

1. **Q-M17-A (umbral de costo alto)** — ¿Qué disparador hace aparecer el CTA "Anclar como canónica"? Opciones: (a) cualquier monto > $0; (b) ≥ $X absoluto (sugerir $100/mes); (c) ≥ Y% del gasto total mensual (sugerir 1%); (d) top-N (sugerir top 5 por costo entre detected pero no canónicas).
2. **Q-M17-B (CTA con/sin contrato)** — ¿El CTA aparece solo cuando `hasContract === true`, o también sin contrato (donde reemplazaría implícitamente el flujo de "firmar primero")?
3. **Q-M17-C (handling de prefill duplicado)** — Si la key del `?prefill=` ya está en el wizard, ¿scroll-to-key, toast informativo, o no-op silencioso?
4. **Q-M18-A (arquitectura M18)** — ¿Client-side approximation, server query con debouncing, o híbrido (aprox + reemplaza con exacto)?
5. **Q-M18-B (semántica de "estimación" en wizard)** — ¿El footer ESTIMA optimista (asume que el cliente completará los values aún vacíos), o PESIMISTA (excluye keys-sin-values igual que producción)? Afecta copy ("Estimación optimista" warning).
6. **Q-M18-C (ventana M18)** — ¿90 días (consistente con la fuente del wizard) o mes vigente (consistente con `/contract` HeroStrip)?
7. **Q-M19-A (fórmula counterfactual)** — ¿"key target ausente Y resto-required-presentes" (AND-fiel) o "key target ausente" (simple)? Confirmar shape exacto del SQL antes de implementar.
8. **Q-M19-B (live vs explicit)** — En el form de excepción, ¿query live con debounce 400ms en cada change, o botón "Estimar impacto" explícito?
9. **Q-M19-C (ventana M19)** — Mes vigente vs 90d. Recomendado mes vigente.
10. **Q-M19-D (edge $0)** — ¿Mostrar "Sin impacto este mes ($0)" o omitir la línea?
11. **Q-cross-A (¿se mergea Sprint 2.5 con Sprint 3.2/3.3 skipped?)** — Confirmar que Sprint 2.5 es la siguiente prioridad post-Sprint 4 (versus saltar a Wave 3 o features nuevas).

## 12. Asserts (post-craft, no ahora)

Para cuando se pase a implementación:

- **A-M17-1:** Click en "Anclar como canónica" desde Explorer aterriza en `/contract/edit` con la key visible en el listado del wizard (E2E sería ideal; mínimo: render test del wizard con `?prefill=Application_Service`).
- **A-M17-2:** Si `?prefill=` viene con chars peligrosos (`'`, `"`, `;`, `--`), el wizard NO crashea — lo ignora silenciosamente.
- **A-M18-1:** Footer del wizard muestra `$0` cuando `keys.length === 0` y se actualiza al agregar la primer key.
- **A-M18-2:** Cifras del footer usan `tabular-nums` y `Intl.NumberFormat`.
- **A-M19-1:** Lista de excepciones en `/contract` muestra el delta correcto por cada excepción persistida (unit test del query builder counterfactual).
- **A-M19-2:** Form en `/contract/sub-overrides` muestra "Sin impacto este mes ($0)" cuando la sub no tiene gasto en la key target.
- **A-copy:** `pnpm --filter web test copy-no-voseo` y `copy-no-anglicismos` siguen pasando.
- **A-typecheck/lint/build:** validation gate Next 16 (timeout 600s) verde antes de commit.

## 13. Status

**Discovery completo. Esperando decisiones del usuario en §11.** Una vez resueltas Q-M17-A/B/C, Q-M18-A/B/C, Q-M19-A/B/C/D y Q-cross-A, se procede a `/impeccable craft` para abrir `feat/tag-quality-sprint-2-5` y aplicar los cambios.
