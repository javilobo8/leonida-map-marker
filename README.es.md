# Leonida Map Marker

[English](README.md) · **Español**

Mapa interactivo de Leonida (GTA VI) para llevar tus propias anotaciones. Pon un pin donde quieras, dale título y descripción, elige una categoría, márcalo como completado y sigue todo desde una lista con búsqueda y filtros.

**Demo:** https://javilobo8.github.io/leonida-map-marker/ · **Código:** https://github.com/javilobo8/leonida-map-marker

La interfaz está en **español e inglés**. Usa el idioma de tu navegador, y puedes cambiarlo con el selector ES/EN de la parte inferior del panel; la elección se recuerda.

## Funciones

- **Navegación fluida, como Google Maps**: arrastrar, rueda o pellizco para el zoom, doble clic, teclado. Mapas de día y de noche, y una URL que guarda la vista (`#zoom/lat/lng`) para compartirla.
- **Anotaciones** con título, descripción opcional, categoría (interés, misión, coleccionable, tienda, vehículo, otro) y estado de completada.
- **Crear**: botón *Nueva anotación* (o <kbd>N</kbd>) y clic en el mapa, o clic derecho › *Añadir anotación aquí*.
- **Editar** en el panel lateral. Arrastra el pin o haz clic en otro punto para moverla. <kbd>Ctrl</kbd>+<kbd>Enter</kbd> guarda y <kbd>Esc</kbd> cancela.
- **Completar** desde la lista, desde la ficha de la anotación o con clic derecho en su pin. Completar y borrar se pueden deshacer.
- **Lista** con barra de progreso, búsqueda sin distinguir tildes (<kbd>/</kbd>), filtros por estado y categoría (también filtran el mapa) y orden.
- **Importar y exportar** todas las anotaciones en JSON.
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
```

| Atajo | Acción |
| --- | --- |
| <kbd>N</kbd> | Nueva anotación (después, clic en el mapa) |
| <kbd>/</kbd> | Buscar |
| <kbd>L</kbd> | Mostrar u ocultar el panel |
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
src/components/    panel lateral (lista, ficha, editor), controles, menú contextual, avisos
src/i18n/          textos en inglés y español, detección de idioma, formato de números y fechas
src/map/           configuración de teselas, cámara, eventos del mapa
scripts/           plugins de Vite: carpeta local de teselas y API de anotaciones
```

Hecho con React 19, Vite, MapLibre GL JS (mediante react-map-gl), zustand y @tanstack/react-virtual.

## Aviso legal

Proyecto no oficial hecho por fans, sin relación con Rockstar Games, Take-Two Interactive ni MapGenie, y sin su respaldo.

- Grand Theft Auto, el mapa de Leonida y todas las imágenes relacionadas pertenecen a sus respectivos propietarios.
- Las teselas del mapa las sirve MapGenie y siguen siendo propiedad suya y de Rockstar.
- La licencia MIT de este repositorio cubre solo el código fuente.

Si representas a un titular de derechos y quieres que se cambie o retire algo, [abre una incidencia](https://github.com/javilobo8/leonida-map-marker/issues).
