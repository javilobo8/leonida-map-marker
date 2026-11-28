/*
 * MapGenie's public map data for Leonida: the page (category names) and the
 * data API (regions, named points, label styles). Used by the local scripts
 * only; the browser can't read the API from another site.
 */

export const MAP_PAGE = 'https://mapgenie.io/grand-theft-auto-6/maps/leonida';
const MAP_DATA = 'https://mapgenie.io/api/v1/maps/1100/data';
const USER_AGENT =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';

export interface RawRegion {
  id: number;
  parent_region_id: number | null;
  title: string;
  center_x: string;
  center_y: string;
  features?: { geometry?: { type?: string; coordinates?: number[][][] | number[][][][] } }[];
}

export interface MapData {
  regions: RawRegion[];
  locations: RawLocation[];
  styles?: { regionStyles?: Record<string, { label?: string; 'label-text'?: string }> };
}

export interface RawLocation {
  id: number;
  category_id: number;
  region_id: number | null;
  title: string;
  latitude: string;
  longitude: string;
}

export interface RawCategory {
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
export async function fetchCategories(): Promise<Map<number, RawCategory>> {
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

export async function fetchMapData(): Promise<MapData> {
  return JSON.parse(await fetchText(MAP_DATA, 'application/json')) as MapData;
}
