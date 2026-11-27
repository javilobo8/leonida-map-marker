import { memo, useEffect, useMemo } from 'react';
import { Layer, Popup, Source, useMap } from 'react-map-gl/maplibre';
import type { FilterSpecification, MapGeoJSONFeature, MapMouseEvent } from 'maplibre-gl';
import type { Feature, FeatureCollection, Point, Polygon } from 'geojson';
import { useAnnotations } from '../annotations/store';
import { useUi } from '../state/ui';
import { useLocale } from '../i18n';
import { useEggs, text, areaLabel } from './query';
import { addAllEggImages, addEggImage, eggImageId, EGG_GOLD } from './eggImages';
import type { EggProgress } from '../annotations/types';
import type { EasterEgg } from './types';

export const EGG_SOURCE = 'eggs';
const AREA_SOURCE = 'eggs-areas';
export const EGG_PIN_LAYER = 'eggs-pins';
const EGG_SELECTED_LAYER = 'eggs-selected';
const AREA_FILL_LAYER = 'eggs-area-fill';
const AREA_LINE_LAYER = 'eggs-area-line';
/** Hit-test order for clicks: topmost first. */
export const EGG_INTERACTIVE_LAYERS = [EGG_SELECTED_LAYER, EGG_PIN_LAYER];

interface EggPointProps {
  id: string;
  found: boolean;
  icon: string;
  /**
   * Key of the pixel offset that fans out eggs sharing the same spot ("x,y").
   * A string, because array properties can reach the style as strings.
   */
  slot: string;
}

/** icon-offset expression: a lookup from slot key to its [x, y] offset. */
function offsetExpression(offsets: Map<string, [number, number]>) {
  const pairs: unknown[] = [];
  const seen = new Set<string>();
  for (const [x, y] of offsets.values()) {
    const key = `${x},${y}`;
    if ((x === 0 && y === 0) || seen.has(key)) continue;
    seen.add(key);
    pairs.push(key, ['literal', [x, y]]);
  }
  return pairs.length ? ['match', ['get', 'slot'], ...pairs, ['literal', [0, 0]]] : ['literal', [0, 0]];
}

/** Eggs that share a position are spread on a small ring, so each stays clickable. */
function spreadOffsets(eggs: EasterEgg[]): Map<string, [number, number]> {
  const groups = new Map<string, EasterEgg[]>();
  for (const egg of eggs) {
    if (!egg.location) continue;
    const key = `${egg.location.lat.toFixed(5)},${egg.location.lng.toFixed(5)}`;
    const group = groups.get(key);
    if (group) group.push(egg);
    else groups.set(key, [egg]);
  }
  const out = new Map<string, [number, number]>();
  for (const group of groups.values()) {
    if (group.length === 1) {
      out.set(group[0].id, [0, 0]);
      continue;
    }
    const radius = Math.min(12 + group.length * 2.5, 30);
    group.forEach((egg, index) => {
      const angle = (index / group.length) * Math.PI * 2 - Math.PI / 2;
      out.set(egg.id, [Math.round(Math.cos(angle) * radius), Math.round(Math.sin(angle) * radius)]);
    });
  }
  return out;
}

function circle(lng: number, lat: number, radius: number, steps = 72): Polygon {
  const ring: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    ring.push([lng + Math.cos(a) * radius, lat + Math.sin(a) * radius]);
  }
  return { type: 'Polygon', coordinates: [ring] };
}

function usePlacedEggs(): EasterEgg[] {
  const eggs = useEggs();
  const showDebunked = useUi((s) => s.showDebunked);
  return useMemo(
    () => eggs.filter((egg) => egg.location && (showDebunked || egg.status !== 'debunked')),
    [eggs, showDebunked],
  );
}

function toPoints(
  eggs: EasterEgg[],
  found: Record<string, EggProgress>,
  offsets: Map<string, [number, number]>,
): FeatureCollection<Point, EggPointProps> {
  return {
    type: 'FeatureCollection',
    features: eggs.map(
      (egg): Feature<Point, EggPointProps> => ({
        type: 'Feature',
        id: egg.id,
        geometry: { type: 'Point', coordinates: [egg.location!.lng, egg.location!.lat] },
        properties: {
          id: egg.id,
          found: Boolean(found[egg.id]),
          icon: eggImageId(egg.location!.precision, Boolean(found[egg.id])),
          slot: (offsets.get(egg.id) ?? [0, 0]).join(','),
        },
      }),
    ),
  };
}

function toAreas(eggs: EasterEgg[]): FeatureCollection<Polygon, { id: string }> {
  return {
    type: 'FeatureCollection',
    features: eggs
      .filter((egg) => egg.location!.precision === 'area' && egg.location!.radius > 0)
      .map((egg) => ({
        type: 'Feature',
        id: egg.id,
        geometry: circle(egg.location!.lng, egg.location!.lat, egg.location!.radius),
        properties: { id: egg.id },
      })),
  };
}

const ICON_SIZE = ['interpolate', ['linear'], ['zoom'], 8, 0.72, 12, 0.9, 15, 1] as const;

/**
 * Easter eggs on the map: a gold egg per egg (dashed ring when only the area
 * is known), and the area itself drawn only for the egg being looked at.
 * Kept below the annotation layers; toggled with layout visibility so the
 * layer order never changes.
 */
function EggsLayerImpl() {
  const { current: mapRef } = useMap();
  const eggs = usePlacedEggs();
  const found = useAnnotations((s) => s.eggs);
  const filter = useUi((s) => s.eggFilter);
  const visible = useUi((s) => s.eggsOnMap);
  const selectedId = useUi((s) => s.selectedEggId);
  const hoveredId = useUi((s) => s.hoveredEggId);

  const offsets = useMemo(() => spreadOffsets(eggs), [eggs]);
  const points = useMemo(() => toPoints(eggs, found, offsets), [eggs, found, offsets]);
  const iconOffset = useMemo(() => offsetExpression(offsets), [offsets]);
  const areas = useMemo(() => toAreas(eggs), [eggs]);
  const visibility = visible ? 'visible' : 'none';

  const statusFilter = useMemo<FilterSpecification>(() => {
    if (filter === 'pending') return ['!', ['get', 'found']];
    if (filter === 'found') return ['get', 'found'];
    return true as unknown as FilterSpecification;
  }, [filter]);

  const pinFilter = useMemo<FilterSpecification>(
    () => (selectedId ? ['all', statusFilter, ['!=', ['get', 'id'], selectedId]] : statusFilter) as FilterSpecification,
    [statusFilter, selectedId],
  );
  const areaFilter = useMemo<FilterSpecification>(() => {
    const ids = [selectedId, hoveredId].filter((id): id is string => Boolean(id));
    return (ids.length ? ['in', ['get', 'id'], ['literal', ids]] : ['==', ['get', 'id'], '']) as FilterSpecification;
  }, [selectedId, hoveredId]);
  const selectedFilter = useMemo<FilterSpecification>(
    () => ['==', ['get', 'id'], selectedId ?? ''] as FilterSpecification,
    [selectedId],
  );

  // Layers are added in whatever order their sources become ready: keep the
  // egg layers right below the annotations (and so above the map tiles).
  useEffect(() => {
    const map = mapRef?.getMap();
    if (!map) return;
    const order = [AREA_FILL_LAYER, AREA_LINE_LAYER, EGG_PIN_LAYER, EGG_SELECTED_LAYER];
    const fix = () => {
      const ids = map.getStyle()?.layers.map((layer) => layer.id) ?? [];
      const anchor = ids.findIndex((id) => id.startsWith('annotations-'));
      if (anchor < 0 || order.some((id) => !ids.includes(id))) return;
      const inPlace = order.every((id, i) => ids[anchor - order.length + i] === id);
      if (!inPlace) for (const id of order) map.moveLayer(id, ids[anchor]);
    };
    fix();
    map.on('styledata', fix);
    return () => {
      map.off('styledata', fix);
    };
  }, [mapRef]);

  useEffect(() => {
    const map = mapRef?.getMap();
    if (!map) return;
    addAllEggImages(map);
    const onMissing = (e: { id: string }) => addEggImage(map, e.id);
    map.on('styleimagemissing', onMissing);

    const onMove = (e: MapMouseEvent & { features?: MapGeoJSONFeature[] }) => {
      const id = e.features?.[0]?.properties?.id as string | undefined;
      if (!id) return;
      const ui = useUi.getState();
      if (ui.placing || ui.draft) return;
      map.getCanvas().style.cursor = 'pointer';
      ui.setHoveredEgg(id);
    };
    const onLeave = () => {
      const ui = useUi.getState();
      if (!ui.placing) map.getCanvas().style.cursor = '';
      ui.setHoveredEgg(null);
    };
    for (const layer of EGG_INTERACTIVE_LAYERS) {
      map.on('mousemove', layer, onMove);
      map.on('mouseleave', layer, onLeave);
    }
    return () => {
      map.off('styleimagemissing', onMissing);
      for (const layer of EGG_INTERACTIVE_LAYERS) {
        map.off('mousemove', layer, onMove);
        map.off('mouseleave', layer, onLeave);
      }
    };
  }, [mapRef]);

  return (
    <>
      <Source id={AREA_SOURCE} type="geojson" data={areas}>
        <Layer
          id={AREA_FILL_LAYER}
          type="fill"
          filter={areaFilter}
          layout={{ visibility }}
          paint={{ 'fill-color': EGG_GOLD, 'fill-opacity': 0.13 }}
        />
        <Layer
          id={AREA_LINE_LAYER}
          type="line"
          filter={areaFilter}
          layout={{ visibility, 'line-join': 'round' }}
          paint={{ 'line-color': EGG_GOLD, 'line-width': 2, 'line-opacity': 0.9, 'line-dasharray': [2, 1.6] }}
        />
      </Source>
      <Source id={EGG_SOURCE} type="geojson" data={points} promoteId="id">
        <Layer
          id={EGG_PIN_LAYER}
          type="symbol"
          filter={pinFilter}
          layout={{
            visibility,
            'icon-image': ['get', 'icon'],
            'icon-offset': iconOffset as never,
            'icon-size': ICON_SIZE as never,
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
            'symbol-sort-key': ['case', ['get', 'found'], 1, 0],
          }}
          paint={{ 'icon-opacity': ['case', ['get', 'found'], 0.75, 1] }}
        />
        <Layer
          id={EGG_SELECTED_LAYER}
          type="symbol"
          filter={selectedFilter}
          layout={{
            visibility,
            'icon-image': ['get', 'icon'],
            'icon-offset': iconOffset as never,
            'icon-size': ['interpolate', ['linear'], ['zoom'], 8, 0.95, 12, 1.15, 15, 1.3] as never,
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
          }}
        />
      </Source>
    </>
  );
}

export const EggsLayer = memo(EggsLayerImpl);

/** Spoiler-free label on hover, like the annotation tooltip. */
function EggTooltipImpl() {
  const locale = useLocale();
  const hoveredId = useUi((s) => s.hoveredEggId);
  const hidden = useUi((s) => s.draft !== null || s.placing || !s.eggsOnMap);
  const eggs = usePlacedEggs();
  const offsets = useMemo(() => spreadOffsets(eggs), [eggs]);
  const egg = hoveredId ? eggs.find((e) => e.id === hoveredId) : undefined;
  if (!egg?.location || hidden) return null;
  const [ox, oy] = offsets.get(egg.id) ?? [0, 0];
  const area = areaLabel(egg);

  return (
    <Popup
      longitude={egg.location.lng}
      latitude={egg.location.lat}
      anchor="bottom"
      offset={[ox, oy - 20]}
      closeButton={false}
      closeOnClick={false}
      className="pin-tooltip egg-tooltip"
      maxWidth="280px"
    >
      <span className="pin-tooltip__dot" style={{ background: EGG_GOLD }} aria-hidden="true" />
      <span className="pin-tooltip__title">
        {text(egg.label, locale)}
        {area && <span className="egg-tooltip__area">{area}</span>}
      </span>
    </Popup>
  );
}

export const EggTooltip = memo(EggTooltipImpl);
