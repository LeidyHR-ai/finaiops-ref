# Diseño del feature Tag Quality — rediseño completo

**Autor:** Juan Pérez (juan.perez@ti724.com)
**Fecha:** 2026-05-30
**Estado:** Aprobado (decisiones de diseño cerradas en brainstorming sesión `bstagquallity`, pendiente plan de implementación)
**Reemplaza:** El feature Tag Quality actual (5 sub-páginas live desde Fase 0, con `plan-ai` y `trends` placeholder)

> **Nota de renombrado (Plan 2.7, 2026-06-01):** el feature se llama **"Analítica de Tags"** en la UI desde el deploy de Plan 2.7. El archivo del spec, la ruta `/tag-quality`, los identificadores de código (`TagQuality*`, `tag-quality-metrics.ts`, etc.) y los nombres de tablas Postgres (`tag_contracts`, `tag_validation_rules`, …) NO se renombraron — el cambio es solo cosmético. Esta nota queda para que futuras sesiones no se confundan con la divergencia label vs código.

---

## Resumen

Rediseño completo del motor de Tag Quality de FinAiOps. El feature actual ya mide cobertura por costo (parcialmente) y detecta inconsistencias algorítmicas en values, pero sufre de denominador inconsistente entre vistas, dropdown de tag hardcoded, dos dimensiones del score "dummies", placeholders en dos sub-páginas, y no aprovecha asistencia de IA pese a tener Anthropic integrada y schema Postgres listo para ello.

El rediseño separa explícitamente **Calidad** y **Cobertura** como dos métricas independientes (calidad es calidad, cantidad es cantidad — no se componen). Introduce el **Contrato** como pieza central: un acuerdo formal entre cliente y producto sobre qué keys son canónicas, qué values son válidos y cuáles keys son requeridas por sub. El motor detecta hallazgos, propone canonicals con razón explicable, pero **solo sugiere** — la corrección la hace el cliente en Azure. Claude entra exclusivamente en nightly batch para los casos semánticos y en onboarding conversacional asistido para construir el contrato.

---

## Filosofía

Cinco principios que guían el rediseño. Todo lo que esté en este spec debe responder a uno de ellos.

1. **Calidad ≠ Cantidad.** Son dos métricas independientes. No se componen en un score único. Cada una tiene su denominador propio.
2. **El motor sugiere, el cliente decide, Azure se corrige afuera.** No hay automatización de cambios en tags. El feature es de **evidencia + propuesta**, no de remediación.
3. **Decisiones explícitas, no zona gris pasiva.** No existe "ignorar y olvidar". Toda inconsistencia y toda etiqueta nueva exige decisión: firmar, silenciar (con razón obligatoria), o resolver en Azure. Silenciar difiere pero no elimina.
4. **Cost-weighted siempre.** Todo se mide en dólares, no en cantidad de recursos. La salsa secreta del producto es unit economics.
5. **Comercial brief-grade.** El feature tiene que ser explicable en un minuto a un FinOps lead que no conoce el código. Y servir igual para TI724 hoy que para cualquier cliente futuro en multi-tenant Fase 1.

---

## Alcance estricto

- **Datos:** Silver `silver_focus_cost` (FOCUS 1.0r2 + extensiones Azure) + tablas gold de tags (`monthly_spend_by_tag`, `daily_spend_by_tag`). NO se modifica el pipeline `~/FOCUS/`.
- **Activos persistentes nuevos:** Tablas Postgres del feature (algunas ya existen sin uso, se activan) + container nuevo en Blob Storage de FinAiOps para MDs versionados de contratos.
- **No se construye:** Remediación automática (responsabilidad de `tag-curator`, producto externo vía MCP). Tampoco governance temporal (recordatorios de re-firma, ciclos), que viene de un producto FinOps externo vía MCP.
- **Multi-tenant Fase 1:** El diseño contempla per-tenant en todas las entidades, pero la implementación efectiva multi-tenant es trabajo separado.

---

## Decisiones de diseño cerradas

Tabla resumen consolidada de todo lo decidido en la sesión de brainstorming. Cada fila tiene su contexto detallado en las secciones que siguen.

| Tema                                         | Decisión                                                                                                                                                                                                            |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Métricas**                                 | Dos scores independientes: `Calidad` y `Cobertura`. No hay score compuesto.                                                                                                                                         |
| **Calidad**                                  | (Replanteada en Plan 2.7 — dispersión ortográfica de keys conceptualmente equivalentes.) Hasta entonces, la pill del Resumen muestra "Próximamente" en vez de un número.                                            |
| **Cobertura-key**                            | Unidad básica: `% del costo donde una key está presente con value no vacío`. Funciona con cualquier key detectada en silver, haya o no contrato.                                                                    |
| **Cobertura del contrato**                   | **Promedio simple** de Cobertura-key sobre las keys requeridas del contrato (cada key cuenta igual, sin ponderar por costo). 0 keys requeridas → `null`.                                                            |
| **Cobertura sin contrato**                   | Banner "Firmá tu contrato para métricas estratégicas" + pre-selección automática de la key con **mayor costo** detectada en silver (proxy exploratorio). Pill muestra Cobertura de esa key.                         |
| **Value vacío**                              | Se trata exactamente igual que sin tag (untagged). No cubierto, no entra al denominador de calidad.                                                                                                                 |
| **Contrato global**                          | Único por tenant. Define keys canónicas, values canónicos por key, y marca `is_required` por key.                                                                                                                   |
| **Sub-based contract**                       | Opcional. Cada sub puede **aflojar** requeridas globales (desmarcar). No puede inventar keys distintas ni cambiar values canónicos. Default = herencia del contrato global.                                         |
| **Construcción del contrato**                | Wizard con Claude siempre presente. Datos enriquecen cuando hay (path híbrido). Si el cliente no tiene tags, Claude conversa para construir desde cero (greenfield).                                                |
| **Documentación del contrato**               | Cada firma o modificación genera un MD versionado en Blob Storage de FinAiOps, prefijo por tenant. Postgres es la fuente de verdad operativa; el MD es el documento humano legible.                                 |
| **Confianza de hallazgos**                   | 3 niveles: case/separadores (alta, algorítmico) → typo cercano (media, algorítmico) → semántico distinto (baja, Claude).                                                                                            |
| **Regla del canonical (cluster no anclado)** | Catálogo declarado → Adopción (subs que lo usan) → Plata (más $).                                                                                                                                                   |
| **Ancla del canonical**                      | Indefinida. Se ancla cuando el cliente firma el catálogo o tipifica un hallazgo. Cambios posteriores de adopción/plata NO mueven un canonical anclado. Solo el cliente reabre el contrato manualmente.              |
| **Rol de Claude**                            | Nightly batch (detección semántica, razón en español, values "sinsentido"). + Onboarding conversacional (brainstorming sutil para construir contrato). NUNCA on-demand sobre datos pre-procesados, ni en page-load. |
| **Caché de Claude**                          | Persistir respuesta semántica por cluster. Invalida con edición de catálogo o aparición de variante nueva en el cluster.                                                                                            |
| **Hallazgo: unidad de gestión**              | Es la instancia concreta detectada en una corrida: cluster de variantes + lista de ResourceIds afectados en ese momento. Si entran recursos nuevos con la misma variante, son hallazgo nuevo.                       |
| **Silenciar — mecanismo unificado**          | Aplica a hallazgos de inconsistencia, alertas de etiqueta nueva y alertas de etiqueta canónica inactiva. Slider 1-90 días. No renovable (al vencer, re-tipificar). Razón obligatoria libre.                         |
| **Silencio — audit**                         | Guarda quién (usuario autenticado), cuándo, justificación, vencimiento.                                                                                                                                             |
| **Silencio incómodo**                        | ≤ 3 días para vencer. Badge punto (sin número) en la nav lateral.                                                                                                                                                   |
| **Silencio y score**                         | Score crudo + score con silenciados aparte mostrados ambos. Silenciar NO mejora la métrica.                                                                                                                         |
| **Cobertura admite silenciar**               | NO. Si un recurso no tiene la key, no se puede esconder. Aparece hasta que se etiquete.                                                                                                                             |
| **Orden de hallazgos en pantalla**           | 1) Proporción del costo total mal identificado (% del tenant). 2) Cantidad de variantes en el cluster (menos = arriba, quick win). 3) Antigüedad (desempate).                                                       |
| **Alertas en Novedades**                     | Dos tipos visualmente diferenciados: etiqueta nueva (verde) + canónica inactiva (amarillo). Misma mecánica de silencio.                                                                                             |
| **Acciones en alerta etiqueta nueva**        | Firmar canónica / Decidir después (= silencio). No existe "ignorar".                                                                                                                                                |
| **Acciones en alerta canónica inactiva**     | Retirar del contrato / Decidir después (= silencio con razón).                                                                                                                                                      |
| **Etiqueta canónica inactiva — umbral**      | Sin aparición en datos durante 60 días → dispara alerta.                                                                                                                                                            |
| **Pestaña Compliance**                       | Vista cruzada cobertura ∩ calidad. NO es un score independiente. Solo aparece cuando contrato firmado completo (keys + values).                                                                                     |
| **Pestaña Historia**                         | Siempre visible. Granularidad jerárquica key→value con drill-down. Filtros: temporal + tipo de evento + búsqueda de texto libre. Captura eventos del cliente, del dato y del motor.                                 |
| **Cold-start de Historia**                   | Ingest YTD del pipeline trae datos con `MIN(ChargePeriodStart)` retroactivo → eventos del dato disponibles desde día 1. Eventos del cliente y del motor solo desde el primer despliegue del feature.                |

---

## Modelo conceptual

### Entidades

| Entidad                | Descripción                                                                                                         | Persistencia                                   |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| **Tenant**             | Cliente del producto. Hoy = TI724. Mañana = cada cliente que entre.                                                 | Postgres (multi-tenant Fase 1)                 |
| **Subscription**       | Sub Azure dentro del tenant.                                                                                        | Heredada del dato (silver / `dim_sub_account`) |
| **Contrato global**    | Acuerdo del tenant sobre qué tags son canónicas, qué values son válidos, y cuáles son requeridas. Único por tenant. | Postgres + MD versionado en Blob               |
| **Sub-based contract** | Override opcional por sub. Solo permite aflojar requeridas, no inventar.                                            | Postgres                                       |
| **Hallazgo**           | Cluster de variantes inconsistentes + lista de ResourceIds afectados en una corrida. Unidad de gestión del motor.   | Postgres                                       |
| **Alerta**             | Detección de evento que requiere decisión del cliente. Dos tipos: etiqueta nueva, canónica inactiva.                | Postgres                                       |
| **Silencio**           | Mecanismo unificado para deferir decisiones sobre hallazgos y alertas.                                              | Postgres                                       |
| **Decisión**           | Acción del cliente sobre un hallazgo o alerta: firmar, retirar, tipificar, silenciar, rechazar, modificar.          | Postgres con audit                             |
| **Evento de historia** | Cualquier cosa que pasó en la línea de tiempo de una etiqueta: aparición, decisión del cliente, decisión del motor. | Postgres (append-only)                         |

### Tag = key + value

Una etiqueta Azure es un par `key = value`. Por ejemplo:

- `Application_Service = "FinAiOps"` — key dice **qué dimensión etiquetás**; value dice **cuál concretamente**.
- `Environment = "prod"`
- `CostCenter = "TI724-Cloud"`

El feature trabaja sobre los dos lados del par. La consistencia y la calidad se evalúan en ambos planos.

### Catálogo (parte del contrato)

El catálogo lista keys canónicas y values canónicos por key:

```
Contrato global TI724 (firmado 2026-05-30 por juan.perez@ti724.com)
├── Application_Service (requerida: sí, values: libre)
├── Environment        (requerida: sí, values: prod, dev, qa, staging)
├── CostCenter         (requerida: sí, values: TI724-Cloud, TI724-Dev, TI724-Operations)
└── Owner              (requerida: no, values: libre — email del responsable)

Sub-based contracts:
└── TI724-PRUEBAS: aflojada CostCenter (no requerida en esta sub)
```

---

## Métricas y scores

### Definiciones precisas

**Cobertura-key** (unidad básica) — sobre el costo total del scope (tenant o sub).

```
Cobertura-key(K) = Σ($ donde la key K está presente con value no vacío) / Σ($ total del scope)
```

Funciona con cualquier key detectada en silver, esté o no firmada en el contrato. Esa independencia es deliberada: permite explorar la realidad de los tags antes de firmar.

**Cobertura del contrato** — agregado sobre las keys requeridas del contrato.

```
Cobertura del contrato = promedio_simple( Cobertura-key(K) | K requerida en el contrato )
```

Promedio simple, cada key cuenta igual, **no ponderado por costo**. Razón: el cliente decide qué dimensiones le importan al firmar el contrato. Si una key requerida cubre poco costo, eso es señal — no debe diluirse al promediar con otra que cubre mucho.

Si el contrato tiene 0 keys requeridas, Cobertura del contrato = `null` (UI muestra "—" o "Firmá una key como requerida").

**Calidad** (Tag Quality Score) — pendiente de re-modelado en Plan 2.7 como **dispersión ortográfica de keys conceptualmente equivalentes**. Hasta entonces, la pill del Resumen muestra "Próximamente" en vez de un número. (Razón: el cómputo anterior — `% values canónicos sobre values presentes` — confundía calidad con compliance-de-values y generaba números no accionables. Mejor honestidad explícita que un número mal modelado.)

### Tabla de qué cuenta como qué (Cobertura-key)

Para una key `Environment`:

| Estado del recurso                             | Cobertura-key(Environment)  |
| ---------------------------------------------- | --------------------------- |
| Sin tag `Environment` (untagged)               | ❌ no cubierto              |
| Con `Environment = ""` (value vacío)           | ❌ no cubierto (= untagged) |
| Con `Environment = "production"` (no canónico) | ✅ cubierto                 |
| Con `Environment = "prod"` (canónico)          | ✅ cubierto                 |

Cobertura **no juzga el value**, solo presencia. El juicio sobre el value (¿es canónico? ¿es válido?) lo da Calidad — fuera de scope hasta Plan 2.7.

### Cómo se muestran en el sidebar y resumen

```
Tag Quality
┌──────────────────────────────────┐
│   Calidad        Próximamente    │
│   Cobertura      72%             │
└──────────────────────────────────┘
```

- **Pill Calidad** — placeholder ("Próximamente" o ícono + tooltip "Disponible en próxima entrega") mientras Plan 2.7 no esté live.
- **Pill Cobertura** — depende del estado del contrato:
  - **Con contrato firmado**: muestra Cobertura del contrato (promedio simple de Cobertura-key sobre las requeridas).
  - **Sin contrato firmado**: muestra Cobertura-key de la key con mayor costo detectada en silver, con nudge "Firmá tu contrato" para señalar que es un proxy exploratorio.

### Score por sub vs tenant

Cada sub tiene Cobertura del contrato calculada con **el mismo cómputo de promedio simple**, restringido al costo de esa sub (mismo cálculo, distinto scope). Aplica también el contrato aflojado de la sub si existe (sub-overrides reducen el conjunto de requeridas).

Cuando el filtro de sub está activo en la UI, los KPIs principales se re-calculan con ese scope sin que el usuario tenga que cambiar de pantalla.

---

## Detección y motor

### Tres niveles de confianza del hallazgo

Distintos niveles de inconsistencia requieren distinto tratamiento:

| Nivel                  | Ejemplo                                                                          | Resuelto por                                                      | Confianza |
| ---------------------- | -------------------------------------------------------------------------------- | ----------------------------------------------------------------- | --------- |
| **Case / separadores** | `Ambiente / ambiente / AMBIENTE` o `Cost_Center / CostCenter`                    | Algoritmo (Levenshtein normalizado, case-fold, strip separadores) | Alta      |
| **Typo cercano**       | `Environmnet / Environment / Enviorment`                                         | Algoritmo (Levenshtein)                                           | Media     |
| **Semántico distinto** | `Environment / AMBIENTE / env / Stage` (concepto "ambiente" en distintas formas) | Claude (juicio semántico)                                         | Baja      |

El UI agrupa hallazgos por nivel de confianza. Los de alta confianza pueden auto-aprobarse con un click ("aprobar todos los de case/separadores"). Los semánticos requieren revisión humana.

### Regla del canonical (cluster no anclado)

Cuando el motor detecta un cluster nuevo, propone canonical aplicando esta prioridad:

1. **Catálogo declarado** — si alguna variante del cluster matchea una key/value firmada como canónica, esa gana.
2. **Adopción** — si ninguna variante está en el catálogo, gana la que más subs usan.
3. **Plata** — si la adopción empata, gana la que más $ representa.

Esta regla aplica **únicamente a clusters NO anclados**. Los clusters anclados (post-acción del cliente) mantienen su canonical sin que el motor lo mueva.

### Ancla del canonical

El canonical de un cluster se ancla cuando ocurre lo primero de:

1. **El cliente firma el contrato.** A partir de ahí, todo lo que esté en el catálogo manda sobre adopción y plata.
2. **El cliente tipifica un hallazgo** (aprobado / modificado / rechazado / silenciado). El canonical de ese cluster específico se sella.

Cambios posteriores en los datos (nueva sub que entra, cambio de adopción, cambio de plata) NO mueven un canonical anclado. Solo lo mueve un cambio explícito en el catálogo declarado del cliente.

Esta regla es crítica: si el motor cambia una propuesta después de que el cliente ya empezó a corregir, destruye la confianza. Detalle en memoria `feedback_tag_quality_canonical_stability`.

### Caché de Claude

Las respuestas semánticas de Claude se persisten por cluster en `consistency_findings.detection_method = 'llm'` con `ai_rationale` y `proposed_canonical`. Esto evita re-pagar tokens en cada nightly batch para clusters que no cambiaron.

Invalidación del caché:

- El cliente edita el catálogo declarado (las propuestas pueden cambiar).
- Aparecen **nuevas variantes** en el cluster que Claude no vio antes (ej. `Stage` aparece junto a los `Environment/env/AMBIENTE` ya cacheados).

---

## Rol de Claude

Claude entra exclusivamente en dos lugares. NUNCA en page-load ni on-demand sobre datos pre-procesados.

### 1. Nightly batch (modo principal)

Corre una vez por noche por tenant, sincronizado con el pipeline FOCUS. Tareas:

- **Detección semántica.** Agrupa variantes que el algoritmo no puede unir solo (idiomas, abreviaturas, sinónimos). Ej: `Environment ≈ AMBIENTE ≈ env`.
- **Generación de la razón en español natural** que el cliente lee. Ej: "Te propongo `Environment` porque está en tu catálogo declarado, los 12 recursos con `AMBIENTE` representan $1.200/mes vs $8.300 de `Environment`, y todas tus subs lo usan menos una."
- **Detección de values "sinsentido"** más allá del heurístico actual (que solo entiende inglés). Detectar `prueba`, `temporal_juan`, `aaa`, `test_de_pedro`, etc.

Resultado materializado en Postgres → el cliente abre la pantalla y todo está pre-procesado. UX rápida.

**Cap por tenant.** Para que el costo en tokens sea predecible y no escale con el comportamiento del cliente, se aplica un cap nightly por tenant (cantidad de clusters o tokens). Excedentes se difieren a la siguiente noche. La decisión del valor exacto del cap es comercial.

### 2. Onboarding conversacional (modo asistido)

Cuando el cliente firma su contrato (primera vez o reapertura), Claude entra como conversación on-demand.

- **Brainstorming sutil.** Claude pregunta cosas como: "¿necesitás separar costos por ambiente?", "¿hacés chargeback por proyecto?", "¿quiénes son los dueños de los recursos en tu empresa?". De las respuestas, mapea a keys del FinOps Foundation (Application, Environment, CostCenter, Owner, Project, BusinessUnit, Compliance).
- **Path adaptativo.** Si el cliente ya tiene tags en sus datos, Claude complementa con lo que el motor escaneó. Si no tiene tags, Claude construye el contrato desde cero conversando.
- Latencia tolerada (segundos por respuesta) — UX conversacional.

### Qué NO hace Claude

- **No corre en page-load.** Latencia (3-10s en un dashboard es mala UX) + costo no predecible (cliente que abre 10 veces al día paga 10 veces).
- **No corre on-demand sobre hallazgos pre-procesados.** Los datos no cambian entre snapshots del pipeline (2/día). Re-correr da el mismo resultado.
- **No genera scripts Azure CLI ni remedia.** Eso es `tag-curator`.

---

## Onboarding del contrato

El onboarding tiene **un wizard con Claude siempre presente**. Los datos enriquecen cuando hay.

### Modos según estado de los datos del cliente

| Modo                           | Estado del cliente                                                             | Comportamiento                                                                                                      |
| ------------------------------ | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| **Data-driven puro**           | Cliente con tags ya consistentes y abundantes                                  | Motor escanea silver, propone candidatos basados en lo encontrado. Claude no entra.                                 |
| **Híbrido**                    | Cliente con tags parciales (típico, ~90% de los casos según data del producto) | Motor escanea, Claude complementa con sugerencias FinOps Foundation que faltan. Conversación enriquecida con datos. |
| **Greenfield puro con Claude** | Cliente sin tags o con muy pocos                                               | Claude conversa para armar el contrato desde cero, sin input del dato.                                              |

El cliente no elige el modo explícitamente. El wizard decide según lo que encuentra en silver y arranca la conversación apropiada. La UX es la misma en los tres casos: una conversación con Claude que termina con el cliente firmando el contrato.

### Flujo de firma

1. Cliente arranca onboarding.
2. Wizard escanea silver y determina el modo.
3. Claude conduce la conversación (mapeando a FinOps Foundation cuando aplica).
4. Cliente revisa la propuesta resultante (keys + values + requeridas) antes de firmar.
5. Cliente firma → contrato se persiste en Postgres + se genera MD versionado en Blob.
6. Si quiere afinar por sub, entra al submenú **Subscription base contract** (opcional).

### Reapertura del contrato

El cliente puede reabrir el contrato en cualquier momento desde la UI. Eso dispara:

- Edición del contrato (puede ajustar keys, values, requeridas).
- Invalidación del caché de Claude (las propuestas pueden cambiar).
- Generación de una nueva versión del MD en Blob.
- Re-corrida del nightly batch con el nuevo contrato.

Solo el cliente decide cuándo reabrir. No hay recordatorios automáticos (eso es del producto FinOps externo vía MCP).

---

## Documentación del contrato (MD + Blob)

Cada firma o modificación del contrato genera un archivo Markdown legible y se almacena en Blob Storage de FinAiOps.

### Estructura del Blob

```
finaiops-contracts/
  └── <tenant_id>/
      ├── contract_v1.md         (firma inicial)
      ├── contract_v2.md         (primera modificación)
      ├── contract_v3.md         (segunda modificación)
      └── metadata.json          (índice: versiones, fechas, autores)
```

- **Container/prefijo por tenant.** Aísla por cliente. Permisos: cada tenant solo lee sus propios contratos.
- **Versionado incremental** (`v1`, `v2`, ...). Append-only — no se sobreescribe nunca.
- **MD legible** sin código ni internals. Tabla de keys, marca de requerida, tabla de values por key, lista de sub-based contracts (excepciones aflojadas).

### Casos de uso del MD

- Auditoría comité — prueba formal del acuerdo entre cliente y producto.
- Compartir con equipo Azure del cliente — referencia legible de cómo deben etiquetar.
- Versionado histórico — "¿cuándo cambiamos `CostCenter` de opcional a requerida?".
- Consumo del `tag-curator` externo vía MCP — el otro producto puede leer el contrato actual para generar planes de remediación.

### Postgres vs Blob

Postgres es la fuente de verdad operativa (consultas, actualizaciones, joins). Blob es el documento humano legible. No hay sincronización compleja: cada firma genera ambos en una sola transacción, y el MD es derivado de Postgres.

---

## Pestañas de la UI

El feature Tag Quality tiene una lista creciente de pestañas. La navegación final (agrupación, submenús) se resuelve cuando esté la lista cerrada — ver TBD.

### 1. Resumen

KPIs principales: `Calidad` (placeholder "Próximamente" hasta Plan 2.7) y `Cobertura %` (promedio simple de Cobertura-key sobre las requeridas del contrato, o Cobertura-key de la key de mayor costo si no hay contrato). Si hay silencios activos, muestra el score crudo + score con silenciados aparte. Filtro sub recalcula al scope de la sub elegida.

Sección de quick wins (los 3 hallazgos de mayor `% costo mal identificado × cantidad de variantes bajas` — los más fáciles de cerrar con más impacto).

Alertas pendientes (si hay etiquetas nuevas o canónicas inactivas) con CTA a la pestaña Novedades.

### 2. Cobertura

**Dos sub-vistas** dentro de `/tag-quality/coverage`, con toggle `[Explorador] [Evolución]` arriba del pill grande. URL: `?view=evolution` activa Evolución; default sin param = Explorador.

#### 2.1 Explorador (vista por defecto)

Un dropdown de key + filtro sub + pill grande con el número. NO matriz horizontal listando todas las keys.

| Estado           | Comportamiento al entrar                                                                                                                                                                                                                   |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Con contrato** | Pill arriba muestra **Cobertura del contrato** (promedio simple de Cobertura-key sobre las requeridas). Drill-down por key disponible vía dropdown — todas las keys (requeridas + no requeridas + detectadas no canónicas) seleccionables. |
| **Sin contrato** | Banner "Firme el contrato para métricas estratégicas" + pre-selección automática de la key con **mayor costo** detectada en silver. Pill muestra Cobertura-key de esa key.                                                                 |

Filtro sub aplicable en ambos estados — re-calcula con scope de la sub elegida (incluye sub-overrides cuando aplican).

#### 2.2 Evolución (Plan 2.8)

Gráfico de línea de Cobertura del contrato (o de una key específica) en el tiempo. Controles:

- **Granularidad**: día / semana / mes (default) / año.
- **Rango**: 1m / 3m / 6m (default) / 12m / todo. Auto-clamp a 35d cuando granularidad ∈ {día, semana} y rango pedido excede.
- **Key**: agregado del contrato (default cuando hay contrato) o key específica del dropdown.
- **Vista**: Agregado (una línea, respeta filtro sub global) / Por sub (multi-línea, una serie por sub, ignora filtro sub).

KPIs comparativos debajo del gráfico: cobertura actual, vs período anterior, vs inicio del rango. En modo Por sub se reemplaza por tabla compacta `Sub | Actual | vs ant | vs inicio`.

Fuente de datos:

- Granularidad **mes / año** → `monthly_spend_by_tag` (full history).
- Granularidad **semana / día** → `daily_spend_by_tag` (35 días).

Plan 2.8 entrega solo Cobertura. Calidad (dispersión ortográfica) viene en Plan 2.9 como **segunda línea sobre el mismo gráfico** — el componente reserva el slot desde día 1.

Spec dedicado: [2026-06-02-tag-quality-plan-2-8-evolution-design.md](2026-06-02-tag-quality-plan-2-8-evolution-design.md).

Compliance (cruce cobertura ∩ calidad) y matriz horizontal del contrato quedan fuera del alcance hasta que Calidad se re-modele en Plan 2.9 y la decisión de Plan 2.10 sobre Cobertura-value (distribución de costos por value).

### 3. Consistencia

Lista de hallazgos del motor (clusters de variantes). Cada hallazgo muestra:

- Variantes detectadas con su costo y sub de origen.
- Canonical propuesto con razón en español.
- Acciones: aprobar / modificar / rechazar / silenciar.

Orden: `% costo total mal identificado` → `cantidad de variantes (menos = arriba)` → `antigüedad` (desempate).

Filtros: por nivel de confianza (case/typo/semántico), por sub, por key.

### 4. Convención

Naming, specificity (placeholder, GUID, single-char, numeric-only), sprawl alerts. Mantiene el motor algorítmico actual + enriquecimiento de Claude para values "sinsentido" en español.

### 5. Novedades (con badge cuando hay alertas pendientes)

Dos tipos de alerta visualmente diferenciados:

| Tipo                           | Color    | Mensaje                                                  | Acciones                                                    |
| ------------------------------ | -------- | -------------------------------------------------------- | ----------------------------------------------------------- |
| **Etiqueta nueva**             | Verde    | "Apareció `Owner` en los datos. No está en tu contrato." | Firmar canónica / Decidir después (silencio)                |
| **Etiqueta canónica inactiva** | Amarillo | "`CostCenter` no aparece en los datos hace 60 días."     | Retirar del contrato / Decidir después (silencio con razón) |

La alerta de "etiqueta nueva" aplica tanto a keys nuevas como a values nuevos dentro de keys canónicas.

### 6. Silencios pendientes (gris)

Pestaña visualmente sutil (color gris en la nav). Lista todos los silencios activos del tenant:

- Por hallazgos.
- Por alertas de etiqueta nueva.
- Por alertas de canónica inactiva.

Cada silencio muestra: qué silenció, quién, cuándo, justificación, cuándo vence.

Badge punto en la nav lateral cuando hay silencios "incómodos" (≤ 3 días para vencer).

### 7. Historia

Siempre visible. Granularidad jerárquica:

- Vista key (timeline general de la key, eventos agregados).
- Drill-down a value (timeline específico de un value).

Filtros: temporal (presets + custom), tipo de evento (cliente / dato / motor), búsqueda de texto libre.

Eventos capturados:

- **Del cliente:** firma del contrato, modificación, tipificación de hallazgos, silencios, aflojadas por sub, retiros.
- **Del dato:** primera aparición de la key/value en silver (retroactivo con MIN(ChargePeriodStart) gracias al ingest YTD), última aparición, picos de cobertura, drops bruscos.
- **Del motor:** Claude tipificó cluster, propuesta de canonical cambió, alertas disparadas.

### 8. Trends — PARCIALMENTE CUBIERTO POR Plan 2.8

La Evolución temporal de **Cobertura** quedó cubierta dentro de la pestaña Cobertura (sub-tab 2.2) en Plan 2.8 — sin requerir `tag_quality_runs`, leyendo `monthly_spend_by_tag` + `daily_spend_by_tag` directo.

Pendiente para Plan 6 (Historia auditable completa): Calidad/Compliance en el tiempo, snapshots versionados, eventos del cliente y del motor sobre la misma línea de tiempo. Eso sí requiere `tag_quality_runs` poblado por el nightly batch.

### 9. Plan IA — TBD

Placeholder existente del feature actual. Pendiente decidir si se reutiliza como chat scoped a Tag Quality, se elimina, o se rediseña.

---

## Ciclo de vida

### Hallazgo de inconsistencia

```
[Nuevo]
   │ cliente abre y revisa
   ▼
[Tipificado] (aprobado/modificado/rechazado)
   │ canonical anclado, pero el dato sigue mostrando la variante
   │ alguien va a Azure y corrige los recursos
   ▼
[Resuelto] — desaparece automáticamente del listado
```

Variante: si en lugar de tipificar, el cliente silencia → el hallazgo pasa a `Silenciado` con vencimiento. Al vencer, vuelve a `Nuevo` y se re-tipifica.

### Alerta de etiqueta nueva

```
[Detectada en nightly]
   │
   ├──► [Firmada canónica] — entra al contrato, métricas se recalculan
   │
   └──► [Silenciada con razón] — calidad baja persiste, vence y reaparece como Nueva
```

### Alerta de canónica inactiva

```
[60 días sin aparición en datos]
   │
   ├──► [Retirada del contrato] — deja de ser canónica, métricas se recalculan sin ella
   │
   └──► [Silenciada con razón] — sigue en el contrato pendiente de decisión, vence y reaparece
```

### Silencio

```
[Creado] (slider 1-90 días, razón obligatoria, audit con usuario)
   │
   │ se acerca el vencimiento
   ▼
[Incómodo] (≤ 3 días) — badge punto en la nav
   │
   │ vence (no renovable)
   ▼
[Vencido] — el hallazgo/alerta original reaparece como Nuevo, hay que re-tipificar
```

---

## Persistencia

### Postgres (fuente de verdad operativa)

Tablas existentes (algunas con uso parcial, otras sin uso):

- `consistency_findings` — ya existe. Se amplía con campos para tipo de hallazgo, decisión del cliente, ResourceIds afectados.
- `tag_quality_runs` — ya existe, sin uso. Se activa para snapshots nightly (input de Historia y Trends).
- `tag_validation_rules` — ya existe, sin uso. Se refactoriza de `ownerId: users.id` a `tenantId` para multi-tenant correcto.

Tablas nuevas a crear:

- `tag_contracts` — versionado del contrato global por tenant.
- `tag_contract_keys` — keys del contrato (con `is_required`, fecha de firma).
- `tag_contract_values` — values canónicos por key.
- `tag_contract_sub_overrides` — sub-based contracts (qué keys requeridas se aflojan por sub).
- `tag_alerts` — alertas de etiqueta nueva y canónica inactiva.
- `tag_silences` — silencios unificados (sobre hallazgos, alertas etc), con audit.
- `tag_history_events` — eventos append-only para la pestaña Historia.

### Fabric (silver/gold)

Solo lectura. El feature NO escribe a Fabric. Los datos crudos vienen del pipeline `~/FOCUS/` que se mantiene intacto.

### Blob Storage (FinAiOps)

Container nuevo `finaiops-contracts/<tenant_id>/contract_v<N>.md` para MDs versionados. Permisos por tenant.

### Cold-start

- **Ingest YTD del pipeline.** El pipeline trae datos year-to-date desde el primer onboarding, así que silver tiene historia de cada key/value desde inicio del año actual. La pestaña Historia tiene contenido desde día 1 (eventos del dato calculados retroactivamente con `MIN(ChargePeriodStart)`).
- **Eventos del cliente** solo aparecen desde el primer despliegue del feature en producción.
- **Eventos del motor** solo aparecen desde la primera corrida del nightly batch post-deploy.

---

## Out of scope explícito

Lo siguiente NO se construye en este feature. Si aparece en una sesión de implementación, debe rechazarse y referirse al producto correspondiente.

| Out of scope                                                                                                                         | Por qué                                                                                  | Quién lo hace                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| **Remediación automática** (Azure CLI scripts, deep links al Portal, one-click fix, Terraform mass-update)                           | El motor solo evidencia; la acción es del cliente en Azure.                              | `tag-curator` (producto separado, integrado vía MCP). Memoria `project_tag_curator_external_product`. |
| **Governance temporal** (recordatorios de re-firma del contrato, ciclos de revisión periódica, vencimientos por tiempo del catálogo) | El contrato firmado dura indefinidamente; solo el cliente decide reabrir manualmente.    | Producto FinOps externo (integrado vía MCP). Memoria `project_finops_mcp_integration_scope`.          |
| **Notificaciones por email/Slack/Teams**                                                                                             | No hay infraestructura de notificaciones hoy en FinAiOps.                                | Trabajo separado, no prioritario.                                                                     |
| **Pricing del costo de tokens Claude**                                                                                               | Decisión comercial, no técnica. Hay opciones: absorber, facturar aparte, cuota por plan. | Equipo comercial / sales.                                                                             |

---

## TBD para sesiones siguientes

Cabos sueltos que quedaron deliberadamente abiertos en este brainstorm. Cada uno necesita su propia conversación antes de implementar.

| TBD                                              | Descripción                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ~~**Trends (sub-tema 2)** — Cobertura~~          | **CERRADO en Plan 2.8** ([spec](2026-06-02-tag-quality-plan-2-8-evolution-design.md)). Cobertura del contrato en el tiempo con granularidad día/semana/mes/año, rango configurable, KPIs comparativos, multi-línea por sub. Sin requerir `tag_quality_runs` — lee gold tables existentes. Calidad/Compliance en el tiempo pasan a Plan 6 (Historia auditable completa). |
| **Breakdowns dentro de pestañas**                | Cobertura y Calidad por subscripción, por categoría de servicio, por resource group, por owner. El feature actual tiene breakdown parcial por ServiceCategory — validar si se mantiene, mejora o rediseña.                                                                                                                                                              |
| **Recursos sin sub (legacy / outliers)**         | Cómo aparecen en las métricas. Si entran al denominador o se segregan.                                                                                                                                                                                                                                                                                                  |
| **Plan IA — decisión**                           | Pestaña placeholder hoy. ¿Se reutiliza como chat scoped a Tag Quality, se elimina, o se rediseña como surface comercial del nightly batch de Claude?                                                                                                                                                                                                                    |
| **Navegación cuando la lista de pestañas crece** | Hoy estaríamos en 7-9 pestañas dentro de Tag Quality. UX se vuelve denso. ¿Agrupar en submenús? ¿Reorganizar?                                                                                                                                                                                                                                                           |
| **Multi-tenant Fase 1 — operativo**              | Storage per-tenant para MDs (decisión: ya tomada — blob por tenant en nuestro storage). Pool de Claude per-tenant. Aislamiento de Postgres. Onboarding del primer cliente que no sea TI724.                                                                                                                                                                             |
| **Pricing del feature**                          | Cómo se factura el costo de tokens Claude (absorbe FinAiOps en el pricing, se factura aparte por consumo, cuota incluida en plan).                                                                                                                                                                                                                                      |
| **Cap de tokens Claude por nightly batch**       | Valor numérico concreto (cantidad de clusters o tokens) para el cap por tenant. Decisión comercial + técnica.                                                                                                                                                                                                                                                           |

---

## Memorias relacionadas

Decisiones de este brainstorm que se guardaron como memoria para sesiones futuras:

- `feedback_tag_quality_canonical_stability` — el canonical se ancla post-acción; cambios de adopción/plata posteriores no lo mueven.
- `project_finops_mcp_integration_scope` — governance temporal viene de producto FinOps externo vía MCP.
- `project_tag_curator_external_product` — remediación automática es producto separado `tag-curator` vía MCP.

---

## Próximo paso

Cuando este spec esté aprobado, la siguiente sesión arranca con el skill `writing-plans` para producir el plan de implementación detallado. El plan va a desglosarse en fases (probable: refactor de schema Postgres → motor del contrato → wizard de onboarding → integración Claude nightly → pestañas UI nuevas → MD/Blob → migración del feature actual).
