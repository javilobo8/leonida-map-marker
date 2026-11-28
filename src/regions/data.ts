import { create } from 'zustand';
import type { Feature, Polygon } from 'geojson';
import type { RegionProps, RegionsDocument } from './types';

const DATA_URL = `${import.meta.env.BASE_URL}regions.json`;

interface RegionsState {
  doc: RegionsDocument | null;
  load: () => Promise<void>;
}

export const useRegions = create<RegionsState>()((set, get) => ({
  doc: null,
  load: async () => {
    if (get().doc) return;
    try {
      const res = await fetch(DATA_URL, { headers: { Accept: 'application/json' } });
      if (!res.ok) return;
      const doc = (await res.json()) as RegionsDocument;
      if (doc?.regions?.features && doc.labels?.features) {
        index = buildIndex(doc.regions.features);
        set({ doc });
      }
    } catch {
      /* no zones: the map works without them */
    }
  },
}));

export function loadRegions() {
  void useRegions.getState().load();
}

/* ---------- Which zone is a point in? ---------- */

interface Indexed {
  feature: Feature<Polygon, RegionProps>;
  bbox: [number, number, number, number];
}

let index: Indexed[] = [];

function buildIndex(features: Feature<Polygon, RegionProps>[]): Indexed[] {
  return features
    .map((feature) => {
      let west = Infinity;
      let south = Infinity;
      let east = -Infinity;
      let north = -Infinity;
      for (const [lng, lat] of feature.geometry.coordinates[0] ?? []) {
        west = Math.min(west, lng);
        east = Math.max(east, lng);
        south = Math.min(south, lat);
        north = Math.max(north, lat);
      }
      return { feature, bbox: [west, south, east, north] as [number, number, number, number] };
    })
    // Deepest first, so the first hit is the most specific zone.
    .sort((a, b) => b.feature.properties.depth - a.feature.properties.depth);
}

function inRing(ring: number[][], lng: number, lat: number): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function contains(polygon: Polygon, lng: number, lat: number): boolean {
  const [outer, ...holes] = polygon.coordinates;
  if (!outer || !inRing(outer, lng, lat)) return false;
  return !holes.some((hole) => inRing(hole, lng, lat));
}

/** The most specific zone at a point and its parent, e.g. { name: "Downtown", parent: "Vice City" }. */
export function regionAt(lng: number, lat: number): RegionProps | null {
  for (const { feature, bbox } of index) {
    if (lng < bbox[0] || lng > bbox[2] || lat < bbox[1] || lat > bbox[3]) continue;
    if (contains(feature.geometry, lng, lat)) return feature.properties;
  }
  return null;
}
