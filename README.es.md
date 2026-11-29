# Leonida Map Marker

[English](README.md) · **Español**

Mapa interactivo de Leonida (GTA VI) para llevar tus propias anotaciones y buscar easter eggs. Pon un pin donde quieras, dale título y descripción, elige una categoría, márcalo como completado y sigue todo desde una lista con búsqueda y filtros. Al lado de tus notas tienes una guía de easter eggs sin spoilers, hecha a partir de artículos y guías de la comunidad.

**Demo:** https://javilobo8.github.io/leonida-map-marker/ · **Código:** https://github.com/javilobo8/leonida-map-marker

La interfaz está en **español e inglés**. Usa el idioma de tu navegador, y puedes cambiarlo con el selector ES/EN de la parte inferior del panel; la elección se recuerda.

## Funciones

- **Navegación fluida, como Google Maps**: arrastrar, rueda o pellizco para el zoom, doble clic, teclado. Mapas de día y de noche, y una URL que guarda la vista (`#zoom/lat/lng`) para compartirla.
- **Anotaciones** con título, descripción opcional, categoría (interés, misión, coleccionable, tienda, vehículo, otro) y estado de completada.
- **Crear**: botón *Nueva anotación* (o <kbd>N</kbd>) y clic en el mapa, o clic derecho › *Añadir anotación aquí*.
- **Editar** en el panel lateral. Arrastra el pin o haz clic en otro punto para moverla. <kbd>Ctrl</kbd>+<kbd>Enter</kbd> guarda y <kbd>Esc</kbd> cancela.
- **Completar** desde la lista, desde la ficha de la anotación o con clic derecho en su pin. Completar y borrar se pueden deshacer.
- **Lista** con barra de progreso, búsqueda sin distinguir tildes (<kbd>/</kbd>), filtros por estado y categoría (también filtran el mapa) y orden.
- **Zonas y barrios**: los nombres de condados, áreas y barrios aparecen sobre el mapa con una tipografía de estilo GTA, con más detalle cuanto más te acercas. Los bordes son discretos y la zona bajo el cursor se resalta. La barra inferior indica en qué zona estás. Se muestran u ocultan con el botón del mapa o con <kbd>Z</kbd>.
- **Easter eggs sin spoilers**: una segunda pestaña reúne los easter eggs que ha encontrado la comunidad. De cada uno solo ves dónde empieza y qué necesitas (hora, clima, progreso de la historia…). Qué es, los pasos y la recompensa quedan tras el botón *Mostrar spoilers*. Márcalos como encontrados, fíltralos y míralos en el mapa (punto exacto o zona aproximada).
  - **Ordénalos** con los pendientes primero, por fecha de descubrimiento (los más recientes o los primeros), por fecha en que se añadieron a la guía, por zona o por nombre. Al ordenar por fecha o por zona, la lista se divide en secciones (un día, un mes, o una zona con cuántos llevas encontrados en ella).
  - **Nuevos desde tu última visita**: un aviso y una etiqueta *Nuevo* en lo que la guía ha añadido desde la última vez que entraste, con *Ver solo los nuevos* y *Marcar como vistos*.
  - **Filtros rápidos**: *En la vista del mapa* (solo lo que cae en la parte del mapa que estás viendo; la lista cambia al mover el mapa), *Punto exacto*, *Sin requisitos* (puedes ir ya) y *Confirmados*. Se combinan con la búsqueda y el estado, y el mapa muestra los mismos que la lista.
  - **Uno al azar** abre un easter egg pendiente de la lista, y la ficha tiene flechas de anterior y siguiente para recorrerla. También muestra cuándo se publicó la primera noticia de cada uno y cuándo se añadió a la guía.
- **Importar y exportar** todas las anotaciones (y los easter eggs que hayas encontrado) en JSON.
- **Adaptado al móvil**: en el teléfono el panel se abre como una hoja desde abajo.
- **Rápido con miles de anotaciones**:
  - Los pines se dibujan con WebGL desde una sola fuente GeoJSON, que se actualiza con pequeñas diferencias.
  - El hover usa feature-state, así que mover el ratón nunca re-renderiza React.
  - La lista está virtualizada.
  - Con poco zoom, los pines que se solapan se ocultan: ganan los pendientes y cada anotación sigue visible como un punto.

## Puesta en marcha

Necesita Node.js 20.19 o superior.

```bash
npm install
npm run dev      # servidor de desarrollo con recarga en caliente: http://127.0.0.1:5173
npm start        # build de producción + servidor local (más rápido con muchas anotaciones)
npm test         # pruebas (Node.js 22.18+): orden y filtros de easter eggs, fechas de descubrimiento
```

| Atajo | Acción |
| --- | --- |
| <kbd>N</kbd> | Nueva anotación (después, clic en el mapa) |
| <kbd>/</kbd> | Buscar |
| <kbd>L</kbd> | Mostrar u ocultar el panel |
| <kbd>Z</kbd> | Mostrar u ocultar zonas y barrios |
| <kbd>Esc</kbd> | Cancelar la colocación, cerrar la anotación abierta |
| Clic derecho | Menú del mapa: añadir aquí, copiar coordenadas, centrar, acercar |

## Dónde se guardan las anotaciones

**En local** (`npm run dev` o `npm start`):

- Una pequeña API dentro del servidor de Vite lo guarda todo en `data/annotations.json`, unos 400 ms después de cada cambio.
- La escritura es atómica y la versión anterior queda en `data/annotations.json.bak`.
- Con `ANNOTATIONS_FILE=ruta/al/archivo.json` usas otro archivo.
- `data/` está excluido de git.

**En GitHub Pages** (o cualquier alojamiento estático) no hay servidor. Las anotaciones se guardan en el almacenamiento local del navegador. Usa *⋯ › Exportar a JSON* para hacer copia e *Importar desde JSON* para recuperarlas o llevarlas a otro dispositivo.

Cada anotación tiene esta forma:

```json
{ "id": "…", "lat": 0.41644, "lng": -0.66139, "title": "Casa segura", "description": "…",
  "category": "interes", "completed": false, "createdAt": 0, "updatedAt": 0, "completedAt": null }
```

Los identificadores de categoría se guardan en español (`interes`, `mision`, `coleccionable`, `tienda`, `vehiculo`, `otro`) sea cual sea el idioma de la interfaz. Las coordenadas son latitud y longitud en el espacio Web Mercator del mapa: los mismos valores que copia el clic derecho › *Copiar coordenadas*.

## Easter eggs

La lista está en `public/easter-eggs.json`, así que funciona igual en local y en GitHub Pages. Para buscar novedades:

```bash
npm run eggs:update
```

o pulsa **Buscar novedades** en la pestaña Easter eggs (solo en local, con `npm run dev` o `npm start`).

Cómo funciona:

- La búsqueda la hace [Claude Code](https://claude.com/claude-code) en modo automático (`claude -p`), así que necesitas el comando `claude` instalado y con la sesión iniciada. Solo puede buscar y leer páginas web: no toca tus archivos.
- El script ejecuta TypeScript directamente, así que necesita Node.js 22.18 o posterior (la aplicación funciona desde la 20.19).
- La **fase 1** busca a lo grande (en inglés y en español, en medios, wikis, Reddit…) y anota los easter eggs que aún no están en la lista.
- La **fase 2** investiga esos candidatos en grupos pequeños y en paralelo. Lee las fuentes, busca una confirmación independiente y redacta cada uno en español y en inglés, en dos partes:
  - sin spoilers: título neutro, dónde empezar y requisitos;
  - con spoilers: nombre, resumen, pasos, recompensa, notas y fuentes.
- Cada easter egg queda como *confirmado* (dos o más fuentes independientes, o un vídeo claro), *sin confirmar* o *descartado*. Los que están sin confirmar se vuelven a revisar en las siguientes búsquedas.
- La respuesta se valida contra un esquema JSON y se **fusiona** con la lista. Nunca se borra nada ni cambian los identificadores, así que tu progreso se conserva.
- La posición en el mapa nunca la inventa el modelo:
  - El modelo elige la zona, y el lugar exacto cuando está claro que es el mismo sitio, de una lista de nombres de lugares del mapa.
  - El script lo convierte en un punto exacto o en una zona aproximada.
  - Esa lista se descarga de los datos públicos del mapa de MapGenie en `data/places.json` (excluido de git) y se renueva cada semana.
- Una búsqueda tarda entre 5 y 15 minutos.
- Con el modelo por defecto cuesta unos pocos dólares a precio de lista de la API; la terminal muestra la estimación. Con una suscripción a Claude, ese gasto cuenta para el uso de tu plan.
- Si se acaba el presupuesto, los candidatos que falten quedan para la siguiente búsqueda.

Opciones:

| Opción | Qué hace |
| --- | --- |
| `--focus auto` | Busca el tipo de easter egg que lleva más tiempo sin buscarse (los temas están en `scripts/easter-eggs/sources.ts`) |
| `--focus "referencias a películas"` | Centra la búsqueda en el tema que quieras |
| `--model opus` | Búsqueda más exhaustiva y más lenta |
| `--budget 6` | Límite de gasto por búsqueda, en dólares (10 por defecto) |
| `--parallel 4` | Grupos que se investigan a la vez |
| `--dry-run` | Busca, pero no guarda nada |
| `--replay data/easter-eggs/runs/<archivo>.json` | Vuelve a fusionar una búsqueda guardada |
| `--refresh-places` | Vuelve a descargar los nombres de lugares |
| `--verbose` | Muestra cada búsqueda y cada página; destripa los easter eggs |

La respuesta completa de cada búsqueda se guarda en `data/easter-eggs/runs/`.

Las **fechas de descubrimiento** no las pone el modelo. Después de guardar, `eggs:update` lee la fecha de publicación que cada página de las fuentes declara sobre sí misma (etiquetas meta o JSON-LD) y fecha cada easter egg con la página más antigua que trata de ese easter egg en concreto:

- no cuentan las páginas de referencia ni las que citan tres o más easter eggs: los artículos de recopilación suelen ser anteriores a casi todo lo que recogen;
- tampoco las modificadas más de una semana después de publicarse, porque el easter egg pudo añadirse después;
- una fecha conocida solo puede adelantarse, así que no baila de una búsqueda a otra.

Así consigue fecha más o menos el 60 % de los easter eggs; el resto aparece como *sin fecha conocida* y va al final. Se puede lanzar por separado con `npm run eggs:dates` (`--refetch` vuelve a leer todas las páginas y `--reset` recalcula desde cero). Las fechas de las páginas se guardan en `data/easter-eggs/source-dates.json`.

`scripts/easter-eggs/sources.ts` también le dice a la búsqueda dónde mirar:
- las páginas que recopilan muchos easter eggs, que se releen al empezar cada búsqueda;
- las webs que funcionan bien para un easter egg concreto;
- las que bloquean siempre la lectura automática, que se saltan.

Antes de publicar, `npm run eggs:review` compara la lista con el último commit e informa de:
- lo nuevo;
- posibles duplicados, por nombre y zona por zona;
- palabras que destripan algo en la parte visible;
- enlaces de fuentes muertos (`--fix-links` los quita);
- páginas que convendría añadir a la lista de referencia.

El informe contiene spoilers.

A veces dos guías describen el mismo easter egg con nombres distintos. Se fusionan con `npm run eggs:merge -- <id-que-se-queda> <id-duplicado>`:

- el que se queda toma la descripción con mejores fuentes y todas las fuentes de los dos;
- el identificador del duplicado pasa a ser un alias, así que el progreso guardado con él sigue contando;
- si una búsqueda posterior lo vuelve a encontrar, actualiza el que se quedó.

Los resúmenes salen de guías públicas y siempre enlazan a ellas. Ten cuidado con los *sin confirmar*: a veces las guías no coinciden.

El proyecto incluye además una skill de Claude Code, `.claude/skills/update-easter-eggs`, que hace el ciclo completo: buscar, revisar, fusionar duplicados y publicar. En Claude Code, pide easter eggs nuevos (o escribe `/update-easter-eggs`).

## Zonas

`public/regions.json` contiene los límites y nombres de los 5 condados, 51 áreas y 55 barrios y lugares de Leonida. Salen de los datos del mapa de MapGenie; su API no se puede leer desde otra web, así que se guarda una copia en el repositorio. Para actualizarla:

```bash
npm run regions:update
```

MapGenie dibujó los límites a mano y con pocos puntos, así que donde uno sigue un río se sale de las orillas. Con la copia local de las teselas (`tiles/day-v2`, ver más abajo), el script corrige esos tramos:

- Lee el agua en las teselas del zoom 14, que decodifica con `magick` de ImageMagick.
- Trata las zonas de MapGenie como bordes compartidos, de modo que zonas vecinas mantienen siempre exactamente la misma línea.
- Cada borde que va por un río o un canal se redibuja por el centro del agua, y las uniones entre bordes se desplazan con él.
- Un borde solo cambia si la nueva línea va casi entera por un único cauce entre orillas secas (no por marisma, bahía ni mar) y no se aleja del original.
- Si alguna zona acabara cruzándose consigo misma o con una vecina, o cambiara mucho de tamaño, esos cambios se deshacen.
- Tarda alrededor de un minuto.

Sin las teselas se niega a sobrescribir el archivo; `--raw` guarda los límites de MapGenie tal cual y `--cache` reutiliza la última descarga. Los bordes que siguen calles o costas siguen siendo aproximados; por eso el mapa los traza finos y da protagonismo a los nombres. Los nombres usan la tipografía de estilo GTA de MapGenie, que se carga desde sus servidores igual que las teselas.

## Teselas del mapa

La imagen del mapa **no** forma parte de este repositorio.

- **Origen por defecto:** las teselas se cargan del CDN público de MapGenie.
- **Copia local:** si tienes tus propias teselas organizadas como `<base>/<capa>/{z}/{y}/{x}.jpg`, con las capas `day-v2` y `night-v3` y los zooms del 8 al 16, apunta la aplicación a ellas:

  ```bash
  # .env.local
  VITE_TILE_BASE_URL=/tiles
  ```

  `npm run dev` y `npm start` sirven en `/tiles` una carpeta `tiles/` de la raíz del proyecto. Está fuera de `public/`, así que el build no la copia, y está excluida de git.

En pantallas HiDPI el mapa pide un nivel de zoom más, para que cada píxel de la imagen caiga en un píxel físico en lugar de verse estirado.

## Despliegue en GitHub Pages

`.github/workflows/pages.yml` compila y publica con cada push a `main`. Define:

- `BASE_PATH=/<repo>/`, para que la aplicación funcione bajo la subruta del proyecto;
- `VITE_ANNOTATIONS_API=off`, para que vaya directamente al almacenamiento del navegador.

Se activa en *Settings › Pages › Source: GitHub Actions*.

## Estructura

```
src/annotations/   modelo de datos, validación, estado (zustand), guardado, capa WebGL de pines
src/eggs/          datos de easter eggs, validación, filtros, capa del mapa, botón de búsqueda
src/regions/       zonas y barrios: datos, búsqueda de la zona de un punto, capas del mapa
src/components/    panel lateral (lista, ficha, editor, easter eggs), controles, menú contextual, avisos
src/i18n/          textos en inglés y español, detección de idioma, formato de números y fechas
src/map/           configuración de teselas, cámara, eventos del mapa
scripts/           plugins de Vite: carpeta local de teselas, API de anotaciones y búsqueda de easter eggs
scripts/easter-eggs/  el script de búsqueda: lugares, instrucciones, llamadas a Claude, fusión y fechas de descubrimiento
scripts/regions/   exportación de zonas: descarga, bordes compartidos, ajuste a los ríos
```

Hecho con React 19, Vite, MapLibre GL JS (mediante react-map-gl), zustand y @tanstack/react-virtual.

## Aviso legal

Proyecto no oficial hecho por fans, sin relación con Rockstar Games, Take-Two Interactive ni MapGenie, y sin su respaldo.

- Grand Theft Auto, el mapa de Leonida y todas las imágenes relacionadas pertenecen a sus respectivos propietarios.
- Las teselas del mapa las sirve MapGenie y siguen siendo propiedad suya y de Rockstar. Los límites de las zonas y la tipografía de los nombres también vienen de MapGenie.
- La licencia MIT de este repositorio cubre solo el código fuente.

Si representas a un titular de derechos y quieres que se cambie o retire algo, [abre una incidencia](https://github.com/javilobo8/leonida-map-marker/issues).
