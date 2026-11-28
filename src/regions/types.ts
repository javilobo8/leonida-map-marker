import type { FeatureCollection, Point, Polygon } from 'geojson';

/**
 * Counties, areas and neighbourhoods of Leonida, written to
 * public/regions.json by `npm run regions:update` (source: MapGenie).
 *
 * depth: 1 county, 2 area or town, 3 neighbourhood, 4 smaller place.
 * kind: how MapGenie styles the name (built-up area, nature, single place).
 */
export type RegionKind = 'area' | 'nature' | 'place';

export interface RegionProps {
  id: number;
  name: string;
  depth: number;
  kind: RegionKind;
  /** Parent region name; null for counties. */
  parent: string | null;
}

export interface RegionLabelProps {
  id: number;
  /** Display text, may contain "\n" line breaks. */
  label: string;
  depth: number;
  kind: RegionKind;
}

export interface RegionsDocument {
  version: 1;
  source: string;
  fetchedAt: number;
  regions: FeatureCollection<Polygon, RegionProps>;
  labels: FeatureCollection<Point, RegionLabelProps>;
}
