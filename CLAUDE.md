## Regla Graphify (lectura obligatoria antes de buscar)

Antes de hacer Glob, Grep o Read sobre múltiples archivos, primero:

1. Verifica que `graphify-out/GRAPH_REPORT.md` exista. Si no, sugiéreme correr `/graphify .` y espera mi confirmación.
2. Si existe, léelo primero. Identifica si la respuesta a mi pregunta ya está ahí (god nodes, comunidades, suggested questions).
3. Si la pregunta es sobre relaciones entre módulos, usa `/graphify query "..."` antes de abrir archivos.
4. Si es sobre cómo se conectan dos cosas, usa `/graphify path "NodeA" "NodeB"`.
5. Solo después, si el grafo no responde, abre archivos.

Esta regla aplica salvo que yo te diga explícitamente "ignora el grafo" o "abre directo el archivo X".

## Design context (Impeccable)

Cualquier cambio de UI/UX debe leer primero `PRODUCT.md` (registro, 5 principios, anti-references). `DESIGN.md` describe el sistema de diseño vigente — leerlo antes de introducir tokens, paletas, escalas tipográficas o componentes nuevos. Disonancias con `PRODUCT.md` o `DESIGN.md` se levantan como hallazgo, NO se ignoran.
