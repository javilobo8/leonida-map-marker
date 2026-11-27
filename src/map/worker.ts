import { setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';

/*
 * MapLibre 6 finds its web worker relative to its own module URL. Bundlers move
 * that module, so point MapLibre at the worker file explicitly. Vite emits it
 * as a static asset in production and serves it from node_modules in dev.
 */
setWorkerUrl(workerUrl);
