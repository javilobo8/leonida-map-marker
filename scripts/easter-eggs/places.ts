/*
 * Place names for the update script, so an easter egg described as "in
 * Downtown, next to the Sahara Arena" can be put on the map without asking
 * the model to guess coordinates.
 *
 * Built from MapGenie's public map data (regions and named points) and kept
 * in a local cache, `data/places.json`, which is git-ignored like the tiles:
 * it is MapGenie's work and is only used here as a lookup table.
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fetchCategories, fetchMapData, type RawRegion } from '../mapgenie.ts';

const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/** Categories that are generic or numbered collectibles: no use as a place name. */
const EXCLUDED_CATEGORIES = new Set([
  'ATM',
  'ATM (Towable)',
  'Electric Charger',
  'Bus Stop',
  'Meteorite',
  'Cocaine Flamingo',
  'Gold Doubloon',
  'Basketball Hoop',
  'Under the Bridge',
  'Unique Look',
  'Unique Style',
  'Watch',
  'Fishing Hotspot',
  'Magazine',
  'Unique Playlist',
  'NoFlusher Tag',
  'Top Fun Drones',
  'Unique Weapon Variant',
  "Kenton's Treasure",
  'Arcade Machine',
  'Street Food',
  'Stunt Jump',
  'Knife Flight',
  'Pool Table',
  'Kitty Litter Lab',
  "Wyman's Untowables",
  'Randy Vehicle',
  'Moses Vehicle',
]);
/** Whole groups to skip (trading cards, street-art trash pieces). */
const EXCLUDED_GROUPS = new Set(['Collectible Cards', 'AHOL Street Art - Geographies of Trash', 'Racing']);

export interface Region {
  id: number;
  name: string;
  parentId: number | null;
  /** County first, the region itself last. "Leonida" (the whole map) is left out. */
  path: string[];
  lat: number;
  lng: number;
  /** Radius of a circle with roughly the region's area, in map degrees. */
  radius: number;
}

export interface Place {
  id: string;
  name: string;
  category: string;
  region: string | null;
  lat: number;
  lng: number;
}

export interface Places {
  fetchedAt: number;
  regions: Region[];
  places: Place[];
}

function polygonArea(ring: number[][]): number {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    sum += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]);
  }
  return Math.abs(sum / 2);
}

function regionRadius(region: RawRegion): number {
  let area = 0;
  for (const feature of region.features ?? []) {
    const geometry = feature.geometry;
    if (!geometry?.coordinates) continue;
    const polygons =
      geometry.type === 'MultiPolygon'
        ? (geometry.coordinates as number[][][][])
        : [geometry.coordinates as number[][][]];
    for (const polygon of polygons) if (polygon[0]) area += polygonArea(polygon[0]);
  }
  return Math.max(Math.sqrt(area / Math.PI), 0.004);
}

const round = (value: number) => Math.round(value * 1e6) / 1e6;

async function download(): Promise<Places> {
  const [categories, data] = await Promise.all([fetchCategories(), fetchMapData()]);

  const rawById = new Map(data.regions.map((region) => [region.id, region]));
  const pathOf = (region: RawRegion): string[] => {
    const path: string[] = [];
    for (let at: RawRegion | undefined = region; at; at = at.parent_region_id ? rawById.get(at.parent_region_id) : undefined) {
      if (at.parent_region_id === null) break; // the root is the whole map
      path.unshift(at.title.trim());
      if (path.length > 6) break;
    }
    return path;
  };

  const regions: Region[] = data.regions
    .filter((region) => region.parent_region_id !== null)
    .map((region) => ({
      id: region.id,
      name: region.title.trim(),
      parentId: region.parent_region_id,
      path: pathOf(region),
      lat: round(Number(region.center_y)),
      lng: round(Number(region.center_x)),
      radius: round(regionRadius(region)),
    }));
  const regionName = new Map(regions.map((region) => [region.id, region.name]));

  const places: Place[] = [];
  for (const location of data.locations) {
    const category = categories.get(location.category_id);
    if (!category || EXCLUDED_CATEGORIES.has(category.title) || EXCLUDED_GROUPS.has(category.group)) continue;
    const lat = Number(location.latitude);
    const lng = Number(location.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    places.push({
      id: `p${location.id}`,
      name: location.title.trim(),
      category: category.title,
      region: location.region_id ? (regionName.get(location.region_id) ?? null) : null,
      lat: round(lat),
      lng: round(lng),
    });
  }

  return { fetchedAt: Date.now(), regions, places };
}

/**
 * Cached place table: refreshed weekly (or when `refresh` is set). Falls back
 * to a stale cache, and finally to null, so an update still works without it
 * (eggs are then listed without a map position).
 */
export async function loadPlaces(file: string, refresh = false, log = console.log): Promise<Places | null> {
  let cached: Places | null = null;
  try {
    cached = JSON.parse(await readFile(file, 'utf8')) as Places;
  } catch {
    cached = null;
  }
  if (cached && !refresh && Date.now() - cached.fetchedAt < MAX_AGE_MS) return cached;

  try {
    const fresh = await download();
    await mkdir(dirname(file), { recursive: true });
    await writeFile(`${file}.tmp`, JSON.stringify(fresh), 'utf8');
    await rename(`${file}.tmp`, file);
    log(`Lugares actualizados: ${fresh.regions.length} zonas, ${fresh.places.length} puntos con nombre.`);
    return fresh;
  } catch (err) {
    log(`No se pudo descargar la lista de lugares (${(err as Error).message}).`);
    if (cached) log('Se usa la copia guardada.');
    else log('Los easter eggs se guardarán sin posición en el mapa.');
    return cached;
  }
}
