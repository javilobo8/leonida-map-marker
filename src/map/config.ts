import type { StyleSpecification } from 'maplibre-gl';

/**
 * Where map tiles are loaded from. The imagery belongs to Rockstar Games and
 * is served by MapGenie's CDN by default; it is not part of this repository.
 * Point VITE_TILE_BASE_URL at a local copy (e.g. `/tiles`, see README) to use
 * your own mirror laid out as <base>/<layer>/{z}/{y}/{x}.jpg.
 */
export const TILE_BASE_URL: string =
  import.meta.env.VITE_TILE_BASE_URL || 'https://tiles.mapgenie.io/games/grand-theft-auto-6/leonida';

export type MapLayerId = 'day' | 'night';

export interface MapLayerConfig {
  id: MapLayerId;
  /** Translation key of the visible name. */
  labelKey: 'layer.day' | 'layer.night';
  /** Folder under TILE_BASE_URL. Tile pattern is {z}/{y}/{x} (y before x). */
  path: string;
  /** Ocean colour, shown outside the tiled area so the edges blend in. */
  background: string;
  /** Tile used as the preview image in the layer switcher. */
  thumbnail: { z: number; x: number; y: number };
}

export const MAP_LAYERS: Record<MapLayerId, MapLayerConfig> = {
  day: {
    id: 'day',
    labelKey: 'layer.day',
    path: 'day-v2',
    background: '#2f90b0',
    thumbnail: { z: 11, x: 1020, y: 1021 },
  },
  night: {
    id: 'night',
    labelKey: 'layer.night',
    path: 'night-v3',
    background: '#272963',
    thumbnail: { z: 11, x: 1020, y: 1021 },
  },
};

export function tileTemplate(layer: MapLayerConfig): string {
  return `${TILE_BASE_URL}/${layer.path}/{z}/{y}/{x}.jpg`;
}

export function tileUrl(layer: MapLayerConfig, z: number, x: number, y: number): string {
  return `${TILE_BASE_URL}/${layer.path}/${z}/${y}/${x}.jpg`;
}

/**
 * Tiles are 256 px images. On HiDPI screens (Retina, fractional scaling)
 * drawing them at 128 CSS px makes MapLibre fetch one zoom level deeper, so
 * each image pixel lands on one device pixel instead of being stretched 2x.
 */
export const TILE_SIZE = typeof window !== 'undefined' && window.devicePixelRatio >= 1.5 ? 128 : 256;

/** Native tile zooms available on the CDN (Web Mercator, 256 px tiles). */
export const TILE_MIN_ZOOM = 8;
export const TILE_MAX_ZOOM = 16;

/**
 * Everything the tiles cover: tile 8/127/127, i.e. the square just north-west
 * of lat 0 / lng 0. Format: [west, south, east, north].
 */
export const TILE_BOUNDS: [number, number, number, number] = [-1.40625, 0, 0, 1.40606];

/** The island of Leonida, used for the initial view and "Ver todo". */
export const ISLAND_BOUNDS: [[number, number], [number, number]] = [
  [-0.99, 0.3],
  [-0.31, 1.12],
];

/** How far the camera may wander past the tiled area (ocean only). */
export const MAX_BOUNDS: [number, number, number, number] = [
  TILE_BOUNDS[0] - 0.6,
  TILE_BOUNDS[1] - 0.6,
  TILE_BOUNDS[2] + 0.6,
  TILE_BOUNDS[3] + 0.6,
];

/*
 * MapLibre zoom levels are one lower than 256 px tile zoom levels (it renders
 * in 512 px units), so map zoom 15 shows native z16 tiles. Allowing up to 16.5
 * gives a bit more than one level of overzoom for precise marker placement.
 */
export const MIN_ZOOM = 7.4;
export const MAX_ZOOM = 16.5;

/**
 * Fonts for map labels (zone names), as MapLibre glyph tiles. MapGenie serves
 * the GTA-style "gtaartdeco-bold" face openly, like the map tiles.
 */
export const GLYPHS_URL = 'https://media.mapgenie.io/v2/assets/prod/glyphs/{fontstack}/{range}.pbf';
export const LABEL_FONT = ['gtaartdeco-bold'];

export const BASE_STYLE: StyleSpecification = {
  version: 8,
  glyphs: GLYPHS_URL,
  sources: {},
  layers: [],
};
