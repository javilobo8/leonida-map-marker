# Leonida Map Marker

**English** · [Español](README.es.md)

An interactive map of Leonida (GTA VI) for keeping your own annotations and hunting easter eggs. Drop a pin anywhere, give it a title and a description, pick a category, mark it as done, and track everything from a searchable, filterable list. A spoiler-free easter egg guide, researched from articles and community guides, sits right next to your notes.

**Live demo:** https://javilobo8.github.io/leonida-map-marker/ · **Source:** https://github.com/javilobo8/leonida-map-marker

The interface is available in **English and Spanish**. It follows your browser language, and you can switch with the EN/ES toggle at the bottom of the side panel; the choice is remembered.

## Features

- **Smooth, Google-Maps-style navigation**: drag, wheel or pinch zoom, double-click, keyboard. Day and night maps, and a shareable URL that keeps the view (`#zoom/lat/lng`).
- **Annotations** with title, optional description, category (point of interest, mission, collectible, shop, vehicle, other) and a done state.
- **Create** with the *New annotation* button (or <kbd>N</kbd>) and a click on the map, or right-click › *Add annotation here*.
- **Edit** in a side panel. Drag the pin or click elsewhere to move it. <kbd>Ctrl</kbd>+<kbd>Enter</kbd> saves and <kbd>Esc</kbd> cancels.
- **Mark as done** from the list, from the annotation's detail view, or by right-clicking its pin. Undo is offered for completing and deleting.
- **List** with a progress bar, accent-insensitive search (<kbd>/</kbd>), status and category filters (also applied to the map), and sorting.
- **Zones and neighbourhoods**: county, area and neighbourhood names on top of the map in a GTA-style typeface, more detail as you zoom in, with soft borders and the zone under the cursor highlighted. The status bar tells you which zone you're in. Toggle them with the map button or <kbd>Z</kbd>.
- **Easter eggs without spoilers**: a second tab lists the easter eggs players have found, showing only where each one starts and what you need (time, weather, story progress…). What it is, the steps and the reward stay behind a *Show spoilers* button. Mark them as found, filter, and see them on the map (exact spot, or the approximate area).
  - **Sort** pending first, by discovery date (newest or earliest first), by date added to the guide, by zone or by name. Date and zone sorts split the list into sections (a day, a month, or a zone with how many you've found there).
  - **New since your last visit**: a notice and a *New* badge on what the guide added since you were last here, with *Show only new* and *Mark as seen*.
  - **Quick filters**: *In map view* (only what's in the part of the map you're looking at; the list follows as you move the map), *Exact spot*, *No requirements* (you can go now) and *Confirmed*. They combine with search and status, and the map shows the same eggs as the list.
  - **Pick one** opens a random pending egg from the list, and the detail view has previous/next arrows to step through the list. It also shows when each egg was first reported and when it was added to the guide.
- **Import/export** of all annotations (and your found easter eggs) as JSON.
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
npm test         # unit tests (Node.js 22.18+): easter egg sorting and filters, discovery dates
```

| Shortcut | Action |
| --- | --- |
| <kbd>N</kbd> | New annotation (then click on the map) |
| <kbd>/</kbd> | Search |
| <kbd>L</kbd> | Show / hide the side panel |
| <kbd>Z</kbd> | Show / hide zones and neighbourhoods |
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

## Easter eggs

The list lives in `public/easter-eggs.json`, so it works locally and on GitHub Pages alike. To look for new ones:

```bash
npm run eggs:update
```

or click **Check for new ones** in the Easter eggs tab (only when running locally with `npm run dev` or `npm start`).

How it works:

- The research is done by [Claude Code](https://claude.com/claude-code) in headless mode (`claude -p`), so you need the `claude` CLI installed and logged in. It only gets web search and web fetch: it can't touch your files.
- The script runs TypeScript directly, so it needs Node.js 22.18 or newer (the app itself works with 20.19+).
- **Phase 1** searches broadly (English and Spanish, outlets, wikis, Reddit…) and lists candidate easter eggs that aren't in the list yet.
- **Phase 2** researches the candidates in small batches, in parallel: it reads the sources, looks for an independent confirmation, and writes each one up in English and Spanish, split into a spoiler-free part (label, where to start, requirements) and a spoiler part (name, summary, steps, reward, notes, sources).
- Each egg is marked *confirmed* (two or more independent sources, or clear video), *unconfirmed* or *debunked*. Unconfirmed ones are checked again on later runs.
- Answers are validated against a JSON schema and **merged**: nothing is ever deleted and ids never change, so your progress survives every update.
- Map positions are never guessed by the model. It picks the region (and, when it is clearly the same spot, a named place) from a list of the map's place names. The script turns that into an exact point or an approximate area. That list is downloaded from MapGenie's public map data into `data/places.json` (git-ignored) and refreshed weekly.
- A run takes about 5–15 minutes and, with the default model, costs a few dollars at API list prices (the terminal shows the estimate). With a Claude subscription it counts toward your plan's usage instead. When the budget runs out, the remaining candidates are left for the next run.

Options: `--focus auto` (dig into the kind of easter egg searched least recently; the themes live in `scripts/easter-eggs/sources.ts`), `--focus "references to films and TV"` (any theme you like), `--model opus` (more thorough, slower), `--budget 6` (spending cap per run in USD, default 10), `--parallel 4`, `--dry-run`, `--replay data/easter-eggs/runs/<file>.json` (merge a saved run again), `--refresh-places`, `--verbose` (prints every search and page, which spoils the eggs). Each run's raw answer is saved in `data/easter-eggs/runs/`.

**Discovery dates** don't come from the model. After saving, `eggs:update` reads the publication date that each source page declares about itself (meta tags or JSON-LD) and dates each egg by the earliest page that is about that egg:

- hub pages, and pages cited by three or more eggs, don't count: list articles are usually older than most of what they list;
- neither do pages modified more than a week after publishing, since the egg may have been added later;
- a known date only ever moves earlier, so dates don't jump around between runs.

About 60% of the eggs get a date this way; the rest show *date unknown* and sort last. Run it on its own with `npm run eggs:dates` (`--refetch` reads every page again, `--reset` recomputes from scratch). Page dates are cached in `data/easter-eggs/source-dates.json`.

`scripts/easter-eggs/sources.ts` also tells the research where to look:
- the hub pages that list many eggs, which every run re-reads first;
- the sites that work well for single eggs;
- the sites that always block automated reading, so they are skipped.

Before publishing, `npm run eggs:review` compares the list with the last commit and reports:
- what is new;
- possible duplicates, by name and area by area;
- spoiler words leaking into the visible fields;
- dead source links (`--fix-links` removes them);
- pages worth adding as hubs.

The report contains spoilers.

Sometimes two guides describe the same easter egg under different names. Merge them with `npm run eggs:merge -- <id-to-keep> <duplicate-id>`. The kept egg takes the better-sourced description and all the sources. The duplicate's id becomes an alias, so progress saved under it still counts, and a later run that finds it again updates the kept egg.

The summaries are written from public guides and always link to them. Treat *unconfirmed* entries with care: guides sometimes disagree.

The project also ships a Claude Code skill, `.claude/skills/update-easter-eggs`, that runs the whole cycle: research, review, merge duplicates and publish. In Claude Code, ask for new easter eggs (or type `/update-easter-eggs`).

## Zones

`public/regions.json` holds the borders and names of Leonida's 5 counties, 51 areas and 55 neighbourhoods and places, taken from MapGenie's map data (their API can't be read from another website, so a copy is kept in the repository). Refresh it with:

```bash
npm run regions:update
```

MapGenie's borders are hand-drawn with few points, so where one follows a river it cuts across the banks. With the local tile mirror (`tiles/day-v2`, see below), the script fixes those:

- It reads the water from the zoom-14 tiles (decoded with ImageMagick's `magick`).
- It treats MapGenie's zones as shared borders, so neighbouring zones always keep exactly the same line.
- Each border that runs along a river or canal is redrawn along the middle of the water, and the junctions where borders meet move with it.
- A border is only changed if the new line runs mostly on a single channel between dry banks (not a marsh, a bay or the sea) and stays close to the original.
- If any zone would end up crossing itself or a neighbour, or change size too much, those changes are undone.
- It takes about a minute.

Without the tiles it refuses to overwrite the file; `--raw` saves MapGenie's borders as they are, and `--cache` reuses the last download. Borders that follow roads or coasts stay approximate, so the map draws them thin and keeps the names prominent. Names use MapGenie's GTA-style font, loaded from their servers like the map tiles.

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
src/eggs/          easter egg data, validation, filters, map layer, update button client
src/regions/       zones and neighbourhoods: data, point-in-zone lookup, map layers
src/components/    side panel (list, detail, editor, easter eggs), map controls, context menu, toasts
src/i18n/          English/Spanish UI strings, locale detection, number/date formatting
src/map/           tile configuration, camera helpers, map events
scripts/           Vite plugins: local tile folder, annotations API, easter egg update endpoint
scripts/easter-eggs/  the research script: place names, prompts, Claude runs, merging, discovery dates
scripts/regions/   the zones export: download, shared borders, fitting borders to rivers
```

Built with React 19, Vite, MapLibre GL JS (via react-map-gl), zustand and @tanstack/react-virtual.

## Disclaimer

This is an unofficial fan project, not affiliated with or endorsed by Rockstar Games, Take-Two Interactive or MapGenie.

- Grand Theft Auto, the map of Leonida and all related imagery are the property of their respective owners.
- The map tiles are served by MapGenie and remain their and Rockstar's property. The zone borders and the label font also come from MapGenie.
- The MIT license in this repository applies to the source code only.

If you represent a rights holder and want something changed or removed, please [open an issue](https://github.com/javilobo8/leonida-map-marker/issues).
