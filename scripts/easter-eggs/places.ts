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

const MAP_PAGE = 'https://mapgenie.io/grand-theft-auto-6/maps/leonida';
const MAP_DATA = 'https://mapgenie.io/api/v1/maps/1100/data';
const USER_AGENT =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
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

interface RawRegion {
  id: number;
  parent_region_id: number | null;
  title: string;
  center_x: string;
  center_y: string;
  features?: { geometry?: { type?: string; coordinates?: number[][][] | number[][][][] } }[];
}

interface RawLocation {
  id: number;
  category_id: number;
  region_id: number | null;
  title: string;
  latitude: string;
  longitude: string;
}

interface RawCategory {
  id: number;
  title: string;
  group: string;
}

async function fetchText(url: string, accept: string): Promise<string> {
  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: accept, Referer: MAP_PAGE },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.text();
}

/** Category names live in the map page (`window.mapData = {...}`), not in the data API. */
async function fetchCategories(): Promise<Map<number, RawCategory>> {
  const html = await fetchText(MAP_PAGE, 'text/html');
  const marker = html.indexOf('window.mapData');
  if (marker < 0) throw new Error('mapData not found in the map page');
  const start = html.indexOf('{', marker);
  // Walk to the matching brace; strings may contain braces, so track quotes.
  let depth = 0;
  let inString = false;
  let end = start;
  for (; end < html.length; end++) {
    const ch = html[end];
    if (inString) {
      if (ch === '\\') end++;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === '{') depth++;
    else if (ch === '}' && --depth === 0) break;
  }
  const mapData = JSON.parse(html.slice(start, end + 1)) as {
    groups: { title: string; categories: { id: number; title: string }[] }[];
  };
  const out = new Map<number, RawCategory>();
  for (const group of mapData.groups) {
    for (const category of group.categories) {
      out.set(category.id, { id: category.id, title: category.title, group: group.title });
    }
  }
  return out;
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
  const [categories, data] = await Promise.all([
    fetchCategories(),
    fetchText(MAP_DATA, 'application/json').then(
      (body) => JSON.parse(body) as { regions: RawRegion[]; locations: RawLocation[] },
    ),
  ]);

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
