/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the map tiles: <base>/<layer>/{z}/{y}/{x}.jpg. Defaults to MapGenie's CDN. */
  readonly VITE_TILE_BASE_URL?: string;
  /** Set to `off` for static hosting without the annotations API (browser storage only). */
  readonly VITE_ANNOTATIONS_API?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
