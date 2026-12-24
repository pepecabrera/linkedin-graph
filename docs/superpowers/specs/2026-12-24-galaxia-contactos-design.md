# Galaxia de contactos de LinkedIn: diseño

**Estado:** aprobado el 2026-12-24.

## Intención
Subir el CSV de contactos de LinkedIn y explorarlo como un grafo navegable y visualmente impactante.

## Restricciones
- `Connections.csv` no dice quién conoce a quién: los enlaces se deducen de empresa, tipo de cargo o año.
- Los contactos se procesan en el navegador y no se envían a ningún servidor.

## Enfoques
- **Elegido: galaxia 3D** con `3d-force-graph` (Three.js), web estática en TypeScript con Vite. Máximo impacto y navegación espacial.
- Grafo 2D en canvas: más legible, menos espectacular.
- Servidor con base de datos: solo aportaría cuentas y persistencia, que nadie ha pedido.

## Qué hace
- **Entrada:** arrastrar o elegir el CSV; botón de datos ficticios; error claro si el archivo no es válido.
- **Grafo:** usuario en el centro, grupos como núcleos con tamaño según número de contactos, contactos alrededor, color según tipo de cargo.
- **Navegación:** girar, zoom y vuelo hasta un nodo al hacer clic. Ficha con datos, enlace al perfil y compañeros de empresa.
- **Funciones:** buscador (nombre, empresa, cargo), filtro por tipo de cargo, reagrupar por empresa, cargo o año, línea temporal animada.

## Fuera
Cuentas de usuario, enriquecimiento externo, IA, persistencia entre visitas.

## A criterio de quien construye
Paleta, tipografía, reglas de clasificación de cargos y ajustes de rendimiento.

## Revisión: de galaxia a átomos (2026-12-24)
Sustituye la estética de galaxia. Lo demás sigue vigente.
- **Átomos:** cada grupo es un núcleo; sus contactos, electrones en capas de 2n², las conexiones más antiguas dentro. Quien no comparte empresa queda libre en un halo exterior.
- **Como el grafo de Obsidian:** discos planos, líneas finas, vecinos resaltados al pasar el puntero, rótulos que aparecen al acercarse.
- **Interfaz:** minimalismo suizo monocromo con Inter. El color queda reservado a los tipos de cargo.
- **Temas:** claro y oscuro; sigue al sistema hasta que se elige uno, y se recuerda.
