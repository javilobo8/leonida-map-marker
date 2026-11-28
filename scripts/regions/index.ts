#!/usr/bin/env node
/*
 * Writes public/regions.json: the borders and names of Leonida's counties,
 * areas and neighbourhoods.
 *
 *   npm run regions:update            # download from MapGenie, fit to rivers
 *   npm run regions:update -- --cache # reuse the last download (no network)
 *   npm run regions:update -- --raw   # no local tiles: save MapGenie's borders as they are
 *
 * 1. MapGenie's map data gives the zones and their names (cached in
 *    data/regions.raw.json, git-ignored).
 * 2. Their borders are hand-drawn with few points, so where one follows a
 *    river or canal it cuts across the banks. With the local tile mirror
 *    (tiles/day-v2), snap.ts moves those borders onto the water.
 * 3. The result is checked (all zones present, closed, no crossings, areas
 *    close to the originals) before it replaces public/regions.json, which
 *    is committed so the zones also show on GitHub Pages.
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import type { Feature, Point, Polygon } from 'geojson';
import { MAP_PAGE, fetchMapData, type RawRegion } from '../mapgenie.ts';
import type { RegionKind, RegionLabelProps, RegionProps, RegionsDocument } from '../../src/regions/types.ts';
import { buildTopology, ringArea, ringCoords, selfIntersects, type Coord } from './topology.ts';
import { snapToRivers } from './snap.ts';
import { WaterMask } from './water.ts';

const ROOT = resolve(import.meta.dirname, '../..');
const OUT = join(ROOT, 'public/regions.json');
const RAW = join(ROOT, 'data/regions.raw.json');
const TILES = join(ROOT, process.env.REGIONS_TILES ?? 'tiles/day-v2');

const { values: args } = parseArgs({
  options: {
    cache: { type: 'boolean', default: false },
    raw: { type: 'boolean', default: false },
  },
});

const round = (value: number) => Math.round(value * 1e6) / 1e6;
const KINDS: RegionKind[] = ['area', 'nature', 'place'];

/** MapGenie's zones as a document, borders untouched. */
async function download(): Promise<RegionsDocument> {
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
          properties: {
            id: region.id,
            name,
            depth,
            kind,
            parent: parent && depthOf(parent) > 0 ? parent.title.trim() : null,
          },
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

  return {
    version: 1,
    source: `MapGenie (${MAP_PAGE})`,
    fetchedAt: Date.now(),
    regions: { type: 'FeatureCollection', features: regions },
    labels: { type: 'FeatureCollection', features: labels },
  };
}

async function loadRaw(): Promise<RegionsDocument> {
  if (!args.cache) {
    try {
      const doc = await download();
      await mkdir(join(ROOT, 'data'), { recursive: true });
      await writeFile(RAW, JSON.stringify(doc), 'utf8');
      return doc;
    } catch (err) {
      console.log(`No se pudo descargar de MapGenie (${(err as Error).message}); se usa la copia guardada.`);
    }
  }
  return JSON.parse(await readFile(RAW, 'utf8')) as RegionsDocument;
}

/** Fits river borders to the water and checks the result zone by zone. */
function fitToRivers(doc: RegionsDocument): RegionsDocument {
  const rings = doc.regions.features.map((feature) => feature.geometry.coordinates[0] as Coord[]);
  const topology = buildTopology(rings);
  snapToRivers(topology, new WaterMask(TILES));

  const features = doc.regions.features.map((feature, i) => {
    const ring = ringCoords(topology, topology.rings[i]);
    const before = ringArea(rings[i]);
    const ratio = ringArea(ring) / (before || 1);
    if (ring.length < 4 || selfIntersects(ring) || ratio < 0.7 || ratio > 1.4) {
      throw new Error(`La zona ${feature.properties.name} ha quedado mal (área ×${ratio.toFixed(2)}); no se guarda nada.`);
    }
    return { ...feature, geometry: { type: 'Polygon' as const, coordinates: [ring] } };
  });
  if (features.length !== doc.regions.features.length) throw new Error('Faltan zonas; no se guarda nada.');
  return { ...doc, regions: { type: 'FeatureCollection', features } };
}

async function main() {
  const started = Date.now();
  let doc = await loadRaw();

  if (WaterMask.available(TILES)) {
    console.log('Ajustando a los ríos los bordes que los siguen (tarda alrededor de un minuto)…');
    doc = fitToRivers(doc);
  } else if (!args.raw) {
    throw new Error(
      `No están las teselas locales (${TILES}), que hacen falta para ajustar los bordes a los ríos. ` +
        'Usa --raw para guardar los límites de MapGenie sin ajustar.',
    );
  } else {
    console.log('Sin teselas locales: se guardan los límites de MapGenie sin ajustar.');
  }

  const tmp = `${OUT}.${process.pid}.tmp`;
  await writeFile(tmp, `${JSON.stringify(doc)}\n`, 'utf8');
  await rename(tmp, OUT);

  const count = (d: number) => doc.regions.features.filter((f) => f.properties.depth === d).length;
  console.log(
    `Zonas guardadas en ${OUT}: ${count(1)} condados, ${count(2)} áreas, ${count(3) + count(4)} barrios y lugares ` +
      `(${((Date.now() - started) / 1000).toFixed(0)} s).`,
  );
}

main().catch((err: Error) => {
  console.error(`Error: ${err.message}`);
  process.exit(1);
});
