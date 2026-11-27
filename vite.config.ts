import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { localTiles } from './scripts/vite-local-tiles.ts';
import { annotationsApi } from './scripts/vite-annotations-api.ts';
import { eggsUpdateApi } from './scripts/vite-eggs-update.ts';

// Override to point a test instance at a scratch file.
const annotationsFile = process.env.ANNOTATIONS_FILE ?? 'data/annotations.json';

export default defineConfig({
  // GitHub Pages serves the site from /<repo>/; the workflow sets BASE_PATH.
  base: process.env.BASE_PATH ?? '/',
  plugins: [
    react(),
    localTiles({ dir: 'tiles', route: '/tiles' }),
    annotationsApi({ file: annotationsFile }),
    eggsUpdateApi(),
  ],
  server: {
    port: 5173,
    host: '127.0.0.1',
    // ~175k tile files, the annotations store and the easter egg dataset
    // (the app reloads it itself after an update): never watch them.
    watch: { ignored: ['**/tiles/**', '**/data/**', '**/public/easter-eggs.json*'] },
  },
  optimizeDeps: {
    // Serve MapLibre straight from node_modules in dev so its worker file sits
    // next to it. The worker URL is also set explicitly in src/map/worker.ts.
    exclude: ['maplibre-gl'],
  },
});
