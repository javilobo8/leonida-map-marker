# Leonida Map Marker

**English** · [Español](README.es.md)

An interactive map of Leonida (GTA VI) for keeping your own annotations. Drop a pin anywhere, give it a title and a description, pick a category, mark it as done, and track everything from a searchable, filterable list.

**Live demo:** https://javilobo8.github.io/leonida-map-marker/ · **Source:** https://github.com/javilobo8/leonida-map-marker

The interface is available in **English and Spanish**. It follows your browser language, and you can switch with the EN/ES toggle at the bottom of the side panel; the choice is remembered.

## Features

- **Smooth, Google-Maps-style navigation**: drag, wheel or pinch zoom, double-click, keyboard. Day and night maps, and a shareable URL that keeps the view (`#zoom/lat/lng`).
- **Annotations** with title, optional description, category (point of interest, mission, collectible, shop, vehicle, other) and a done state.
- **Create** with the *New annotation* button (or <kbd>N</kbd>) and a click on the map, or right-click › *Add annotation here*.
- **Edit** in a side panel. Drag the pin or click elsewhere to move it. <kbd>Ctrl</kbd>+<kbd>Enter</kbd> saves and <kbd>Esc</kbd> cancels.
- **Mark as done** from the list, from the annotation's detail view, or by right-clicking its pin. Undo is offered for completing and deleting.
- **List** with a progress bar, accent-insensitive search (<kbd>/</kbd>), status and category filters (also applied to the map), and sorting.
- **Import/export** of all annotations as JSON.
- **Responsive**: on phones the panel becomes a bottom sheet.
- **Fast with thousands of annotations**:
  - Pins are drawn by WebGL from a single GeoJSON source, updated with small diffs.
  - Hovering uses feature-state, so moving the mouse never re-renders React.
  - The list is virtualized.
  - At low zoom, overlapping pins are decluttered: pending ones win, and every annotation stays visible as a dot.

## Getting started

Requires Node.js 20.19+.

```bash
npm install
npm run dev      # development server with hot reload: http://127.0.0.1:5173
npm start        # production build + local server (faster with many annotations)
```

| Shortcut | Action |
| --- | --- |
| <kbd>N</kbd> | New annotation (then click on the map) |
| <kbd>/</kbd> | Search |
| <kbd>L</kbd> | Show / hide the side panel |
| <kbd>Esc</kbd> | Cancel placing, close the open annotation |
| Right-click | Map menu: add here, copy coordinates, center, zoom in |

## Where annotations are stored

**Running locally** (`npm run dev` or `npm start`):

- A small API built into the Vite server saves everything to `data/annotations.json`, about 400 ms after each change.
- Writes are atomic, and the previous version is kept as `data/annotations.json.bak`.
- Set `ANNOTATIONS_FILE=path/to/file.json` to use another file.
- `data/` is git-ignored.

**On GitHub Pages** (or any static hosting) there is no server. Annotations are kept in your browser's local storage. Use *⋯ › Export to JSON* to back them up and *Import from JSON* to restore them or move them to another device.

Each annotation looks like this:

```json
{ "id": "…", "lat": 0.41644, "lng": -0.66139, "title": "Safehouse", "description": "…",
  "category": "interes", "completed": false, "createdAt": 0, "updatedAt": 0, "completedAt": null }
```

Category ids are stored in Spanish (`interes`, `mision`, `coleccionable`, `tienda`, `vehiculo`, `otro`) whatever the interface language. Coordinates are plain latitude/longitude in the map's Web Mercator space: the same values the app copies with right-click › *Copy coordinates*.

## Map tiles

The map imagery is **not** part of this repository.

- **Default source:** tiles are loaded from MapGenie's public tile CDN.
- **Local copy:** if you have your own tiles laid out as `<base>/<layer>/{z}/{y}/{x}.jpg`, with layers `day-v2` and `night-v3` and zooms 8–16, point the app at them:

  ```bash
  # .env.local
  VITE_TILE_BASE_URL=/tiles
  ```

  A `tiles/` folder in the project root is served at `/tiles` by `npm run dev` and `npm start`. It sits outside `public/`, so builds don't copy it, and it is git-ignored.

On HiDPI screens the map requests one zoom level deeper, so each image pixel maps to one device pixel instead of being stretched.

## Deploying to GitHub Pages

`.github/workflows/pages.yml` builds and deploys on every push to `main`. It sets:

- `BASE_PATH=/<repo>/`, so the app works under the project subpath;
- `VITE_ANNOTATIONS_API=off`, so the app goes straight to browser storage.

Enable it under *Settings › Pages › Source: GitHub Actions*.

## Project structure

```
src/annotations/   data model, validation, store (zustand), persistence, WebGL pin layer
src/components/    side panel (list, detail, editor), map controls, context menu, toasts
src/i18n/          English/Spanish UI strings, locale detection, number/date formatting
src/map/           tile configuration, camera helpers, map events
scripts/           Vite plugins: local tile folder and the annotations API
```

Built with React 19, Vite, MapLibre GL JS (via react-map-gl), zustand and @tanstack/react-virtual.

## Disclaimer

This is an unofficial fan project, not affiliated with or endorsed by Rockstar Games, Take-Two Interactive or MapGenie.

- Grand Theft Auto, the map of Leonida and all related imagery are the property of their respective owners.
- The map tiles are served by MapGenie and remain their and Rockstar's property.
- The MIT license in this repository applies to the source code only.

If you represent a rights holder and want something changed or removed, please [open an issue](https://github.com/javilobo8/leonida-map-marker/issues).
