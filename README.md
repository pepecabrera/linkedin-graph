# Átomos: tu red de LinkedIn

Convierte el `Connections.csv` de LinkedIn en un grafo 3D navegable: cada empresa es un núcleo y cada contacto, un electrón. Las capas se llenan de dentro afuera por antigüedad de la conexión. El archivo se procesa en el navegador y no se envía a ningún servidor.

- `npm install` y `npm run dev`: abrir en local
- `npm test`: tests de lectura del CSV y de la disposición
- `npm run build`: web estática en `dist/`

Para cambiar cómo se clasifican los cargos, edita `ROLE_RULES` en `src/contacts.ts`.

Los colores están en `src/style.css` (interfaz) y en `ROLES`, dentro de `src/contacts.ts` (cargos), con un valor para modo claro y otro para oscuro.
