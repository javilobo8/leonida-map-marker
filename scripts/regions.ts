#!/usr/bin/env node
/*
 * Writes public/regions.json: the borders and names of Leonida's counties,
 * areas and neighbourhoods, taken from MapGenie's map data.
 *
 *   npm run regions:update
 *
 * The file is committed so the zones also show on GitHub Pages (MapGenie's
 * API can't be read from another site). Credit to MapGenie is shown in the
 * app's attribution line.
 */
import { rename, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { Feature, Point, Polygon } from 'geojson';
import { MAP_PAGE, fetchMapData, type RawRegion } from './mapgenie.ts';
import type { RegionKind, RegionLabelProps, RegionProps, RegionsDocument } from '../src/regions/types.ts';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = join(ROOT, 'public/regions.json');

const round = (value: number) => Math.round(value * 1e6) / 1e6;
const KINDS: RegionKind[] = ['area', 'nature', 'place'];

async function main() {
  const data = await fetchMapData();
  const styles = data.styles?.regionStyles ?? {};
  const byId = new Map(data.regions.map((region) => [region.id, region]));

  const depthOf = (region: RawRegion) => {
    let depth = 0;
    for (let at = region; at.parent_region_id !== null; depth++) {
      const parent = byId.get(at.parent_region_id);
      if (!parent || depth > 8) break;
      at = parent;
    }
    return depth;
  };

  const regions: Feature<Polygon, RegionProps>[] = [];
  const labels: Feature<Point, RegionLabelProps>[] = [];

  for (const region of data.regions) {
    const depth = depthOf(region);
    if (depth === 0) continue; // the root: the whole map
    const style = styles[String(region.id)] ?? {};
    const kind = KINDS.includes(style.label as RegionKind) ? (style.label as RegionKind) : 'area';
    const parent = region.parent_region_id ? byId.get(region.parent_region_id) : undefined;
    const name = region.title.trim();

    for (const feature of region.features ?? []) {
      const geometry = feature.geometry;
      if (!geometry?.coordinates) continue;
      const polygons =
        geometry.type === 'MultiPolygon'
          ? (geometry.coordinates as number[][][][])
          : [geometry.coordinates as number[][][]];
      for (const polygon of polygons) {
        regions.push({
          type: 'Feature',
          id: region.id,
          geometry: {
            type: 'Polygon',
            coordinates: polygon.map((ring) => ring.map(([lng, lat]) => [round(lng), round(lat)])),
          },
          properties: { id: region.id, name, depth, kind, parent: parent && depthOf(parent) > 0 ? parent.title.trim() : null },
        });
      }
    }

    const lng = Number(region.center_x);
    const lat = Number(region.center_y);
    if (Number.isFinite(lng) && Number.isFinite(lat)) {
      labels.push({
        type: 'Feature',
        id: region.id,
        geometry: { type: 'Point', coordinates: [round(lng), round(lat)] },
        properties: { id: region.id, label: (style['label-text'] ?? name).trim(), depth, kind },
      });
    }
  }

  const doc: RegionsDocument = {
    version: 1,
    source: `MapGenie (${MAP_PAGE})`,
    fetchedAt: Date.now(),
    regions: { type: 'FeatureCollection', features: regions },
    labels: { type: 'FeatureCollection', features: labels },
  };
  const tmp = `${OUT}.${process.pid}.tmp`;
  await writeFile(tmp, `${JSON.stringify(doc)}\n`, 'utf8');
  await rename(tmp, OUT);

  const counts = [1, 2, 3, 4].map((d) => regions.filter((f) => f.properties.depth === d).length);
  console.log(
    `Zonas guardadas en ${OUT}: ${counts[0]} condados, ${counts[1]} áreas, ${counts[2] + counts[3]} barrios y lugares.`,
  );
}

main().catch((err: Error) => {
  console.error(`Error: ${err.message}`);
  process.exit(1);
});
