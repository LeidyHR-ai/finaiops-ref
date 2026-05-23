---
name: FinAiOps
description: Sistema visual del producto FinOps multi-tenant de TI724 — denso, calmo, preciso.
colors:
  # Brand primitives (paleta TI724, OKLCH canónico)
  brand-teal: 'oklch(0.4193 0.0731 212.08)'
  brand-cyan: 'oklch(0.6309 0.1108 213.86)'
  brand-navy: 'oklch(0.2272 0.0983 261.02)'
  brand-sky: 'oklch(0.6352 0.1202 224.84)'
  brand-lime: 'oklch(0.6561 0.1726 135.23)'
  brand-forest: 'oklch(0.5502 0.1547 149.15)'
  brand-pink: 'oklch(0.6928 0.1545 354.99)'
  brand-gray: 'oklch(0.6922 0.0087 293.83)'
  # Semantic (valores de light mode como canónicos; dark documentado en prosa)
  background: 'oklch(1 0 0)'
  foreground: 'oklch(0.18 0.02 250)'
  card: 'oklch(1 0 0)'
  muted: 'oklch(0.97 0.005 250)'
  muted-foreground: 'oklch(0.48 0.02 250)'
  accent: 'oklch(0.95 0.025 213)'
  border: 'oklch(0.92 0.01 220)'
  destructive: 'oklch(0.577 0.245 27.325)'
  # Universal semantic (intencionalmente FUERA de la paleta brand)
  positive-delta: 'oklch(0.628 0.179 149.6)' # ≈ emerald-600 Tailwind
  negative-delta: 'oklch(0.577 0.245 27.325)' # ≈ red-600 Tailwind, = destructive
  # Chart palette (light mode) — orden curado para max separación de hue
  chart-1: 'oklch(0.4193 0.0731 212.08)' # brand-teal — anchor brand
  chart-2: 'oklch(0.6561 0.1726 135.23)' # brand-lime — Δ77° hue
  chart-3: 'oklch(0.6928 0.1545 354.99)' # brand-pink — Δ140° hue
  chart-4: 'oklch(0.6309 0.1108 213.86)' # brand-cyan — Δ141° hue
  chart-5: 'oklch(0.5502 0.1547 149.15)' # brand-forest — Δ65° hue
typography:
  headline:
    fontFamily: 'Montserrat, system-ui, sans-serif'
    fontSize: '1.5rem'
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: '-0.01em'
  title:
    fontFamily: 'Montserrat, system-ui, sans-serif'
    fontSize: '1rem'
    fontWeight: 500
    lineHeight: 1.35
    letterSpacing: 'normal'
  body:
    fontFamily: 'Montserrat, system-ui, sans-serif'
    fontSize: '0.875rem'
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: 'normal'
  label:
    fontFamily: 'Montserrat, system-ui, sans-serif'
    fontSize: '0.75rem'
    fontWeight: 500
    lineHeight: 1.35
    letterSpacing: '0.01em'
  mono:
    fontFamily: "'Roboto Mono', ui-monospace, monospace"
    fontSize: '0.875rem'
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: 'normal'
rounded:
  sm: '0.375rem' # 6px
  md: '0.5rem' # 8px
  lg: '0.625rem' # 10px — radio base
  xl: '0.875rem' # 14px — radio de cards
components:
  button-primary:
    backgroundColor: '{colors.brand-teal}'
    textColor: '{colors.background}'
    rounded: '{rounded.lg}'
    padding: '0 10px'
    height: '32px'
  button-outline:
    backgroundColor: '{colors.background}'
    textColor: '{colors.foreground}'
    rounded: '{rounded.lg}'
    padding: '0 10px'
    height: '32px'
  button-secondary:
    backgroundColor: '{colors.accent}'
    textColor: '{colors.brand-teal}'
    rounded: '{rounded.lg}'
    padding: '0 10px'
    height: '32px'
  button-ghost:
    backgroundColor: 'transparent'
    textColor: '{colors.foreground}'
    rounded: '{rounded.lg}'
    padding: '0 10px'
    height: '32px'
  button-destructive:
    backgroundColor: '{colors.destructive}'
    textColor: '{colors.destructive}'
    rounded: '{rounded.lg}'
    padding: '0 10px'
    height: '32px'
  card:
    backgroundColor: '{colors.card}'
    textColor: '{colors.foreground}'
    rounded: '{rounded.xl}'
    padding: '16px'
  input:
    backgroundColor: '{colors.background}'
    textColor: '{colors.foreground}'
    rounded: '{rounded.lg}'
    padding: '0 12px'
    height: '32px'
---

# Design System: FinAiOps

## 1. Overview

**Creative North Star: "El Panel del Piloto"**

FinAiOps se diseña como el panel de un piloto experto: denso, jerarquizado, sin decoración, donde cada elemento gana su lugar porque ayuda a tomar una decisión, no porque se vea bien. El usuario llega con un problema (anomalía, deriva de tag, costo que subió) y el sistema responde con precisión — no con bienvenida.

Tres atributos dirigen toda decisión visual: **experto** (vocabulario FinOps preservado, no condescendencia), **calmo** (nunca grita; la jerarquía hace el trabajo), **preciso** (cada número tiene contexto suficiente para interpretarlo).

El sistema explícitamente rechaza cuatro patrones del category-reflex de FinOps tooling: hero-metric bento al estilo Apptio / CloudHealth, paletas neón-gamer al estilo Datadog APM, grids de cards idénticas y decoración gradient/glass. La paleta heredada de TI724 (teal calmo + cyan operativo + navy ejecutivo) ya nos saca del primer pozo; las reglas de abajo nos sacan del segundo.

**Key Characteristics:**

- Densidad sin ruido: prefiere tres tablas en una vista que tres modales en cascada.
- Una vista, tres niveles de zoom (CFO → engineering lead → FinOps lead).
- Honestidad de datos como UI feature: D-1 parcial, 0% coverage, tag roto se dicen en el lugar de la decisión.
- Multi-tenant ready: ningún color, copy ni valor hardcoded que asuma TI724.
- Light y dark como peers de primera clase — el polish y la legibilidad valen igual en ambos.

## 2. Colors

Paleta corporativa TI724 (Manual de Marca V2, 2022) en OKLCH, complementada con dos semánticos universales (positivo/negativo) que viven fuera del brand a propósito.

### Primary

- **Teal Asesor** (`oklch(0.4193 0.0731 212.08)` ≈ `#005764`): el color de autoridad de la marca. Se usa en botón primario, estado activo de navegación, KPI titulares de página, link primary. En dark mode el primary flipea a Cyan Activo para mantener contraste — el Teal Asesor queda como acento de segundo nivel.

### Secondary

- **Cyan Activo** (`oklch(0.6309 0.1108 213.86)` ≈ `#009AB2`): la acción más brillante. Focus ring (3 px sobre `ring/50`), links activos, hover de botones outline. En dark mode es el primary.
- **Tinta Profunda** (`oklch(0.2272 0.0983 261.02)` ≈ `#001749`): navy ejecutivo. En light mode aparece como base del foreground (`oklch(0.18 0.02 250)`, derivado); en dark mode es el background del shell.

### Tertiary (paleta de charts)

- **Cielo Datos** (`oklch(0.6352 0.1202 224.84)` ≈ `#0099C1`): tercera serie de datos, ligeramente más fría que Cyan Activo.
- **Lima Indicador** (`oklch(0.6561 0.1726 135.23)` ≈ `#5EA729`): serie verde en charts. **No usar para "good" en deltas** — eso es competencia de Verde Universal (ver más abajo).
- **Bosque Estable** (`oklch(0.5502 0.1547 149.15)` ≈ `#00893A`): verde más profundo, reservado para dark mode chart-5.
- **Magenta de Categoría** (`oklch(0.6928 0.1545 354.99)` ≈ `#E46FA1`): única warm color del set, sirve para diferenciar categoría que rompe el patrón frío.

### Neutral

- **Background light** (`oklch(1 0 0)`): blanco puro como canvas. El único `#fff` aceptado en el sistema — Stitch lo aceptaría, en el resto la regla es tintar todo neutral hacia navy.
- **Background dark** (`oklch(0.18 0.04 252)`): navy profundo, entre `#001749` y negro. Cards en dark suben un step a `oklch(0.23 0.05 256)`.
- **Foreground** (`oklch(0.18 0.02 250)` en light, `oklch(0.98 0 0)` en dark): texto base con tinte navy en light, off-white en dark.
- **Muted foreground** (`oklch(0.48 0.02 250)` en light, `oklch(0.72 0.02 250)` en dark): captions, KPI labels, descriptions de cards.
- **Border** (`oklch(0.92 0.01 220)` en light, `oklch(1 0 0 / 12%)` en dark): borders y rings hairline.
- **Gris Calmo** (`oklch(0.6922 0.0087 293.83)` ≈ `#9C9BA1`): brand-gray del manual, uso ocasional en estados deshabilitados o tags.

### Semantic universal (intencionalmente fuera del brand)

- **Verde Universal** (`oklch(0.628 0.179 149.6)` ≈ Tailwind `emerald-600`): delta positivo en métricas financieras. Convención global (Excel, Bloomberg) — romperla por consistencia brand confunde al CFO.
- **Rojo Universal** (`oklch(0.577 0.245 27.325)` ≈ `red-600`): delta negativo, también `destructive` para botones destructive y errores.

### Named Rules

**La Regla del Acento Raro.** El primary (Teal Asesor en light, Cyan Activo en dark) cubre ≤10% de cualquier pantalla. Su escasez es lo que lo hace legible como "haz esto / esto es activo". Si más del 10% de la vista es primary, algo está mal jerarquizado.

**La Regla del Sin-Neón.** En dark mode, ningún color sube de chroma 0.18 ni de lightness 0.7 sobre el background `oklch(0.18 0.04 252)`. La paleta TI724 cumple este límite por construcción. Cualquier color introducido (charts, alerts, badges) tiene que verificarse contra esta regla antes de comprometerse — el momento que aparezca un cyan ≥0.7L sobre navy oscuro, caímos en el reflex "Datadog APM".

**La Regla Semántica vs Brand.** Verde/rojo para "good/bad" son universales y viven fuera de la paleta brand a propósito. Categorías y series de datos usan la paleta brand. Nunca cruzar: no usar `brand-lime` para "subió bien", no usar `destructive` para "categoría 5 del chart".

## 3. Typography

**Display + Body:** Montserrat (con `system-ui, sans-serif` como fallback), pesos 400 / 500 / 600 / 700 / 800.
**Mono:** Roboto Mono (con `ui-monospace, monospace` como fallback).

**Character:** Montserrat es geométrico, abierto, neutro — sin personalidad gritada pero con suficiente carácter para sostener jerarquía sin necesidad de display family separada. Roboto Mono aparece donde el alineamiento de cifras manda: tablas de costos, IDs FOCUS, ResourceGroup names en columnas.

### Hierarchy

- **Headline** (`font-semibold`, `1.5rem` / 24 px, `line-height 1.2`, `letter-spacing -0.01em`): valores de KPI tile, H1 de subpágina. Es la única tipografía con tracking negativo — la lectura de cifras grandes lo necesita.
- **Title** (`font-medium`, `1rem` / 16 px, `line-height 1.35`): `CardTitle`, headers de sección dentro de página. Usa `--font-heading` que hoy = `--font-sans` (Montserrat) — si en el futuro se introduce un display family, este es el primer slot que cambia.
- **Body** (`font-normal`, `0.875rem` / 14 px, `line-height 1.5`): texto corrido, descriptions de cards, labels de filtros, contenido de chat AI. Línea no excede 75ch en chat ni en explicaciones inline.
- **Label** (`font-medium`, `0.75rem` / 12 px, `letter-spacing 0.01em`): KPI labels, button text en tamaño xs, captions de chart, badges. Tracking ligeramente abierto para legibilidad en tamaño chico.
- **Mono** (`Roboto Mono`, `0.875rem` / 14 px): celdas numéricas de tablas, ResourceId, SubscriptionId, claves FOCUS en columnas. No usar para prosa.

### Named Rules

**La Regla del Cifrado Tabular.** Toda columna numérica de tabla usa Roboto Mono y alineación a la derecha. Toda cifra inline en prosa usa Montserrat (con `tabular-nums` si aparece más de una en la misma línea). El cambio de fuente es la señal "estás leyendo datos para comparar, no narrativa".

**La Regla del Display Implícito.** No introducir una display font separada hasta que aparezca un caso real (hero de landing, error page 404). Montserrat 600 a 24 px hace el trabajo de headline; añadir un Cormorant o Fraunces ahora sería barroquismo.

## 4. Elevation

**Sistema flat con tonal layering.** No hay vocabulario de shadows. Profundidad se comunica por superposición de tints (background → card → muted → accent) y por hairlines de `ring-1` (`ring-foreground/10` en cards). En dark mode, las superficies suben de `oklch(0.18 0.04 252)` (background) a `oklch(0.23 0.05 256)` (card) a `oklch(0.27 0.04 256)` (muted) — escalera tonal en lugar de drop shadow.

La única elevación interactiva es el focus ring: `border-ring` + `ring-3 ring-ring/50` (3 px de cyan al 50% de alpha). Y el feedback de active: `active:translate-y-px` en botones — un desplazamiento de 1 px que comunica el tap sin animar nada más.

### Named Rules

**La Regla del Cero-Sombra.** Ninguna sombra decorativa. Si una superficie necesita "despegarse" del fondo, sube su lightness un step en la escalera tonal o agrega `ring-1 ring-foreground/10`. Drop shadow es siempre el síntoma de que la jerarquía falla.

**La Regla del Hairline.** Cuando se necesita un divisor, es `border-foreground/10` (1 px) o `ring-1 ring-foreground/10`. Nunca `border-2` ni stripes laterales (prohibidos como side-stripe accent por las leyes del skill).

## 5. Components

### Buttons

- **Shape:** `rounded-lg` (10 px). Variantes `xs` / `sm` reducen a `min(rounded-md, 10-12 px)` — el radio nunca sube de 10 px en chips chicos para evitar el look "píldora gamer".
- **Primary** (`bg-primary text-primary-foreground`): Teal Asesor de fondo, blanco/Off-white de texto. Padding `0 10px`, alto `32px` (default). Hover en `<a>` baja a `bg-primary/80`.
- **Outline** (`border-border bg-background`): borde 1 px de border, fondo background, texto foreground. Hover sube a `bg-muted`. En dark usa `border-input` + `bg-input/30`.
- **Secondary** (`bg-secondary text-secondary-foreground`): tint claro de cyan (accent), texto Teal Asesor.
- **Ghost** (`hover:bg-muted`): sin fondo en reposo. Aparece solo cuando hace falta acción muy de bajo perfil (toggle de filtro, dismiss).
- **Destructive** (`bg-destructive/10 text-destructive`): nunca relleno sólido rojo. Tinte 10% + texto rojo — el rojo lleno se reserva para errores realmente terminales (no para "eliminar fila").
- **Link** (`text-primary underline-offset-4`): solo dentro de prosa o cuando la acción es navegar a otra ruta, no para acciones.
- **Hover / Focus:** Focus visible es `border-ring + ring-3 ring-ring/50`. Active es `translate-y-px`. Sin scale, sin shadow, sin animación de color larga — `transition-all` se encarga.

### Cards

- **Corner Style:** `rounded-xl` (14 px) en exterior, `rounded-t-xl` y `rounded-b-xl` en header/footer/img embedded.
- **Background:** `bg-card` (blanco en light, navy panel en dark).
- **Shadow Strategy:** Ninguna. `ring-1 ring-foreground/10` es la única separación del background.
- **Border:** Hairline implícito via ring; el footer agrega `border-t` cuando aparece.
- **Internal Padding:** `py-4` + `px-4` (16 px) default; `data-size=sm` baja a 12 px. Card footer toma `bg-muted/50` para diferenciar slot de acciones secundarias.
- **Cards anidadas: prohibidas.** Si necesitás contenido agrupado dentro de una card, usá `<Separator />` o `border-t pt-4` — nunca una segunda card.

### KPI Tile

- **Layout:** label (label/xs, muted-foreground) → value (headline/2xl semibold) → delta opcional (sm, color universal). Padding 16 px.
- **Hover (cuando es link):** `hover:bg-accent/40 + cursor-pointer + transition-colors`. Sin transform ni shadow.
- **Delta colors:** Verde Universal (≈ emerald-600) para `tone=good`, Rojo Universal (≈ red-600) para `tone=bad`. Flecha ↑/↓ acompaña al color como doble canal — el color no es señal única (alineado con WCAG AA).
- **Nunca:** KPI tile dentro de KPI tile, KPI tile con background brand color de relleno, KPI tile con gradient.

### Inputs / Fields

- **Style:** `rounded-lg`, `border-input`, `bg-background`, alto `32px`, padding `0 12px`. Hairline border, sin shadow.
- **Focus:** Border cambia a `border-ring` + `ring-3 ring-ring/50` (Cyan Activo al 50%). Mismo lenguaje que botones — el sistema entero "se enfoca" con el mismo gesto.
- **Error / Disabled:** Error → `aria-invalid` activa `border-destructive + ring-destructive/20`. Disabled → `opacity-50 + pointer-events-none`.

### Navigation

- **Sidebar shell + topbar:** layout principal. Sidebar fondo `oklch(0.98 0.005 220)` (light) / `oklch(0.21 0.05 254)` (dark), texto `sidebar-foreground`. Item activo: `bg-sidebar-accent` + `text-sidebar-accent-foreground` (acento Cyan).
- **Topbar:** delgado, contiene breadcrumb, theme-toggle y panel de chat. No usar para acción primaria del feature — eso vive dentro del page-content.
- **PageControlBar:** la barra de filtros de página (post-migración 2026-05-18). Es page-level, no global; vive al tope del page-content. Outline buttons + popover de date range. Hairline-bordered, no card-wrapped.

### Tablas (data-table)

- **Density:** alta. `text-sm` body, padding compacto. Headers `font-medium text-muted-foreground text-xs uppercase tracking-wide`.
- **Mono en cifras:** toda columna numérica usa `font-mono tabular-nums text-right`.
- **Bordes:** hairlines horizontales (`border-b border-border`). Sin bordes verticales. Sin zebra striping decorativo — solo si la densidad realmente lo necesita.

### Charts (Recharts)

- **Paleta:** chart-1..5 mapean a {Teal Asesor, Lima Indicador, Magenta de Categoría, Cyan Activo, Bosque Estable} en light; {Cyan Activo, Lima Indicador, Magenta de Categoría, Cielo Datos, Bosque Estable} en dark. Orden curado para max separación de hue entre vecinos en stacked area (Δ77°/Δ140°/Δ141°/Δ65° entre posiciones consecutivas en light). Dark anchora en Cyan Activo porque Teal Asesor pierde contraste sobre navy. **Trade-off conocido:** en dark, chart-1 (Cyan Activo) y chart-4 (Cielo Datos) son perceptualmente cercanos (Δ11° hue, mismo L) — están 3 posiciones aparte para minimizar adyacencia visual; si esto se vuelve problema en charts con 4+ series visibles simultáneas, evolucionar a paleta data-\* dedicada (sesión `/impeccable shape`).
- **Fill opacity en stacked area:** 0.85 (no 0.4). El 40% lee como "acuarela / marketing", choca con la personalidad calmo+preciso. 0.85 conserva un mínimo de feel layered sin caer en pastel.
- **Tooltips:** fondo `bg-popover`, `rounded-md`, `text-sm`. Sin shadow. Pico/punta del tooltip: no usar.
- **Ejes:** `text-xs text-muted-foreground`. Línea base hairline. Grid de fondo opcional (`stroke-border/30`); solo si la lectura lo requiere — no decorativo.
- **XAxis:** `interval="preserveStartEnd"` en charts diarios (decisión consolidada en commit `19be2e4`).

## 6. Do's and Don'ts

### Do

- **Do** documentar el dato faltante en el lugar donde el usuario va a decidir: "D-1 al ~84%, se actualiza ~10:00 UTC" en vez de `0` sin contexto.
- **Do** preferir tabla densa con `text-sm + tabular-nums` sobre tres KPI tiles. La densidad es feature, no bug.
- **Do** usar Verde Universal / Rojo Universal para deltas financieros — convención global vence consistencia brand cuando el usuario es CFO.
- **Do** acompañar el color de delta con flecha y magnitud — doble canal, no señal única (WCAG AA).
- **Do** tintar todo neutral hacia la familia navy (chroma 0.005–0.04). Nunca `#000` ni `#fff` puros, salvo `background` light que es `oklch(1 0 0)` por necesidad de canvas blanco.
- **Do** apoyarse en la escalera tonal para profundidad (background → card → muted → accent) en lugar de drop shadow.
- **Do** revisar todo cambio en light **y** dark antes de pushear — son peers de primera clase.
- **Do** dejar comentario inline cuando un valor parece TI724-hardcoded pero es extension point multi-tenant (ej. el caso `currency state`).

### Don't

- **Don't** usar el patrón **hero-metric bento** (Apptio / CloudHealth / Datadog Cost Estimator): número gigante en card uniforme sin contexto al lado. Si va a haber 2xl semibold, justificarlo con narrativa adyacente.
- **Don't** usar verde-neón ni morado-gamer-ish en dark mode (Datadog APM / Grafana default). La paleta TI724 nos saca de ese pozo — no agregar acentos ne-on que la rompan.
- **Don't** repetir cards idénticas con icono + heading + párrafo. Patrón SaaS-marketing que pertenece a una landing, no a una app.
- **Don't** usar **gradient text, glass cards, side-stripe accents > 1px**. Prohibidos por el skill y por este sistema.
- **Don't** anidar cards. Si necesitás agrupar contenido dentro de una card, usá separator o border-t.
- **Don't** introducir un nuevo color sin verificar contraste WCAG AA en light **y** dark, y sin verificar la Regla del Sin-Neón (chroma ≤ 0.18, lightness ≤ 0.7 sobre background dark).
- **Don't** usar `brand-lime` para "subió bien" ni `destructive` para "categoría 5 del chart". Cruzar la semántica universal con la brand confunde.
- **Don't** introducir Numerario branding en ningún lugar. Marca pausada.
- **Don't** mimicar Azure Cost Management. El usuario está huyendo de esa vista — duplicarla no agrega valor.
- **Don't** usar `box-shadow` decorativo. Si el diseño "necesita" sombra, la jerarquía está fallando — subir tonal o agregar ring-1.
- **Don't** dejar copy en inglés cuando hay equivalente español natural. Excepción: términos FOCUS (`BilledCost`, `EffectiveCost`, `charge_period_start`) y nombres Azure (`Resource Group`, `Subscription`) — son estándar de la industria.
