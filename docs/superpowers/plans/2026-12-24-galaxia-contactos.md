# Galaxia de contactos: plan de implementación

**Goal:** web estática que convierte `Connections.csv` en una galaxia 3D navegable.
**Architecture:** lógica pura (`contacts.ts`, `layout.ts`) separada de la escena (`galaxy.ts`) y de la interfaz (`main.ts`). Posiciones calculadas de forma determinista; una fuerza propia O(n) lleva cada nodo a su sitio.
**Tech Stack:** TypeScript, Vite, 3d-force-graph, three, papaparse. Tests con `node --test`.
**Spec:** `docs/superpowers/specs/2026-12-24-galaxia-contactos-design.md`

## Global Constraints
- Ninguna petición de red con datos del CSV; fuentes servidas en local.
- El contenido del CSV es texto no fiable: `textContent`, y enlaces solo `http(s)`.
- Interfaz en español; teclado y `prefers-reduced-motion` respetados.

## Review Focus (cada punto con su test o comprobación)
1. Notas previas a la cabecera y comas dentro de campos entrecomillados.
2. CSV guardado de nuevo con `;` (Excel en español) o con BOM.
3. Contactos sin empresa, cargo, fecha o email.
4. Archivo que no es de LinkedIn: error claro, sin perder el grafo abierto.
5. Miles de contactos: medir fluidez.

## Tareas
- [x] **1. `src/contacts.ts`** (test: `src/contacts.test.ts`): `parseContacts(csv: string): Contact[]` (lanza `Error` si faltan cabeceras), `classifyRole(position: string): RoleId`, `ROLES`.
- [x] **2. `src/layout.ts`** (test: `src/layout.test.ts`): `buildGroups(contacts, mode): Group[]`; grupos desde 2 contactos, el resto queda como estrella suelta; `placeNodes` da posiciones finitas y repetibles.
- [x] **3. `src/galaxy.ts`**: escena, colores, vuelo de cámara, visibilidad por filtro y fecha.
- [x] **4. `src/main.ts`, `src/style.css`, `src/sample.ts`**: carga, ficha, buscador, filtros, agrupación, línea temporal.
- [x] **5. Verificación** en navegador: datos ficticios, CSV real de formato LinkedIn, CSV inválido, móvil, 5.000 contactos.
