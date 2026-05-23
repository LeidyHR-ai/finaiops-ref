# Product

## Register

product

## Users

Audiencia mixta — tres perfiles que se cruzan en pantallas distintas con tres vocabularios distintos:

- **FinOps lead / cloud cost owner** (usuario primario operativo). Vive en la app varias horas al día. Defiende tag policy, persigue unit cost, abre Tag Quality y Explorer a diario, revisa anomalías en la mañana. Conoce vocabulario FOCUS (BilledCost, EffectiveCost, charge_period_start, allocation). Hoy es Juan en TI724; mañana es el rol equivalente en cada tenant.
- **Engineering leader** (CTO, head of platform). Consume Overview / Trends / Anomalies semanal o mensualmente. Quiere resumen ejecutivo antes que drill-down. Decide reasignaciones de presupuesto y sponsorea iniciativas de optimización.
- **Finance partner / CFO**. Ve costos como números financieros, no como infraestructura. Lee Overview y Spending, exporta a planilla. No abre Explorer.

Contexto de uso: la app vive abierta en una pestaña para el FinOps lead, y se consulta puntualmente por los otros dos. Una misma vista debe poder servir a los tres niveles de zoom sin crear rutas separadas por persona.

## Product Purpose

FinAiOps lee los costos de Azure (dialecto FOCUS sobre Microsoft Fabric) y los entrega como **decisiones**, no como dashboards. El objetivo no es "mostrar cuánto gastaste" — eso lo hace cualquier herramienta — sino bajar a **unit economics** (costo por aplicación, por capacidad, por business driver) y exponer la **calidad del tagging** como bloqueo activo para esa conversación.

Hoy single-tenant TI724 (Fase 0 / MVP, live en producción). El producto va al mercado como SaaS multi-tenant desde 2026-05-16 (Fase 1+).

Éxito = un FinOps lead que abre FinAiOps en lugar de abrir Azure Cost Management, y que se queda treinta minutos porque hay algo para **entender**, no solo algo para **ver**.

## Brand Personality

**Asesor experto, calmo, preciso.**

Voz: cercana a Stripe Dashboard, Linear y los paneles de observability de Vercel. Confianza ganada por densidad y precisión, no por gritos visuales. Datos primero, narrativa corta segundo, decoración cero. Emocionalmente el usuario debería sentirse en compañía de alguien que sabe del tema, no de alguien que está vendiéndole algo.

Tres palabras: **experto · calmo · preciso**.

## Anti-references

Cuatro clichés del FinOps tooling que evitamos activamente:

1. **Hero-metric bento** (Apptio, CloudHealth, Datadog Cost Estimator). Números gigantes en cards uniformes que no informan nada. Si va a haber métrica grande, justifica el espacio con contexto a su lado, no con un label en 12 px gris debajo.
2. **Verde-neón o morado-gamer sobre fondo oscuro** (Datadog APM, New Relic, Grafana default). La paleta-reflejo de "observability tool". La paleta TI724 (teal / cyan / navy) ya nos saca de ese pozo — no agregar acentos neón ni en dark mode.
3. **Grid de cards idénticas con icono + heading + párrafo**. Patrón SaaS-marketing trasladado a app. Repetir afordancias idénticas para cosas distintas obliga al usuario a clasificar visualmente lo que la jerarquía tipográfica debería resolver.
4. **Gradient text, glass cards, side-stripe accents**. Decoración por defecto. Cae en los bans absolutos del skill y los suscribimos.

Además, dos prohibiciones específicas del proyecto:

- **No Numerario branding.** Marca pausada — no operar en su nombre. Hablar siempre de "FinAiOps multi-tenant" o "futuro multi-cliente".
- **No mimicar Azure Cost Management.** El usuario ya está huyendo de esa vista; duplicarla no agrega valor.

## Design Principles

1. **Unit cost primero, totales después.** Toda pantalla debería poder responder "cuánto cuesta una unidad de [aplicación / RG / SKU]" antes de "cuánto gastaste este mes". Cuando hay tradeoff entre un agregado y un cost-per-X, gana el segundo. Es la tesis comercial del producto.
2. **Una vista, tres niveles de zoom.** Cada pantalla sirve al CFO (titular + subtítulo), al engineering leader (sección de contexto), y al FinOps lead (tabla densa o Explorer). No crear rutas "vista para ejecutivo" separadas — la jerarquía resuelve la audiencia, no el routing.
3. **Honestidad de datos como UI feature.** Si un día está parcial (D-1 cutoff), si un tag está roto, si una subscription tiene 0% coverage, decirlo en el lugar donde el usuario va a tomar la decisión, con la magnitud y con el "se actualiza a las X UTC". No esconder. La confianza del producto se gana mostrando lo que falta.
4. **Densidad sin ruido.** El asesor experto prefiere ver tres tablas en una vista que tres modales en cascada. Spacing intencional, jerarquía por tipografía y escala, cards solo cuando son la mejor afordancia para el caso.
5. **Multi-tenant ready en cada decisión visual.** Ningún color, copy ni hardcoded value que asuma TI724. La paleta es heredada como base, pero los acentos, tags canónicos, monedas y nombres de cliente son extension points. Lección ya validada con el currency state.

## Accessibility & Inclusion

- **WCAG AA** mínimo en todos los pares texto/fondo en light y dark mode.
- **`prefers-reduced-motion` respetado** en cualquier animación (transitions, chart enter, tooltip morph). Sin bouncy, sin elastic, sin parallax decorativo.
- **Light y dark como peers de primera clase.** El polish y la legibilidad valen igual en ambos. Default por sistema operativo.
- **Idioma:** UI en español como primaria (mercado Colombia + LATAM). Términos FOCUS y nombres de servicios Azure (BilledCost, EffectiveCost, Resource Group, Subscription) se quedan en inglés porque son estándar de la industria; no traducirlos.
- **Vocabulario FinOps preservado.** La audiencia conoce los términos (KPI, allocation, anomaly, charge). No pretender que no los conoce. Cuando un término es propio del producto (ej. Tag Coverage), explicarlo una vez en su feature y referenciarlo después.
