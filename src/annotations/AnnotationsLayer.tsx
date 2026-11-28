import { memo, useEffect, useMemo, useState } from 'react';
import { Layer, Source, useMap } from 'react-map-gl/maplibre';
import type {
  FilterSpecification,
  GeoJSONSource,
  GeoJSONSourceDiff,
  Map as MapLibreMap,
  MapGeoJSONFeature,
  MapMouseEvent,
} from 'maplibre-gl';
import type { Feature, FeatureCollection, Point } from 'geojson';
import { useAnnotations } from './store';
import { useFilters, searchTerms, matches } from './query';
import { addAllPinImages, addPinImage, pinImageId } from './pinImages';
import { useUi } from '../state/ui';
import { CATEGORY_BY_ID, type Annotation } from './types';

export const SOURCE_ID = 'annotations';
export const PIN_LAYER = 'annotations-pins';
export const SELECTED_LAYER = 'annotations-selected';
const HALO_LAYER = 'annotations-halo';
const DOT_LAYER = 'annotations-dots';
/** Hit-test order: topmost first. */
export const INTERACTIVE_LAYERS = [SELECTED_LAYER, PIN_LAYER, DOT_LAYER];
/** Drawing order, bottom to top. */
export const ANNOTATION_LAYERS = [HALO_LAYER, DOT_LAYER, PIN_LAYER, SELECTED_LAYER];
/** Below this zoom, colliding pins are hidden (their dot stays visible). */
const DECLUTTER_UNTIL_ZOOM = 13;

interface PinProps {
  id: string;
  category: string;
  completed: boolean;
  color: string;
  icon: string;
}

/** Pin scale at zoom 8, 11 and 14 (interpolated in between). */
const PIN_SCALE = [0.7, 0.88, 1] as const;

const iconSize = (scale: number) =>
  [
    'interpolate',
    ['linear'],
    ['zoom'],
    8,
    PIN_SCALE[0] * scale,
    11,
    PIN_SCALE[1] * scale,
    14,
    PIN_SCALE[2] * scale,
  ] as const;

/**
 * All annotations are drawn by the GPU from one GeoJSON source. React only
 * touches it when the data or the filters change; hover goes through
 * feature-state, so moving the mouse never re-renders anything.
 */
function toFeature(a: Annotation): Feature<Point, PinProps> {
  return {
    type: 'Feature',
    id: a.id,
    geometry: { type: 'Point', coordinates: [a.lng, a.lat] },
    properties: {
      id: a.id,
      category: a.category,
      completed: a.completed,
      color: CATEGORY_BY_ID[a.category].color,
      icon: pinImageId(a.category, a.completed),
    },
  };
}

function toCollection(list: Annotation[]): FeatureCollection<Point, PinProps> {
  return { type: 'FeatureCollection', features: list.map(toFeature) };
}

/** Above this many changed features a full setData is cheaper than a diff. */
const MAX_DIFF = 500;

/**
 * Pushes annotation changes into the GeoJSON source as small diffs
 * (updateData) instead of re-sending every feature to the worker. The data
 * never passes through React props.
 */
function useSourceSync(map: MapLibreMap | undefined, initial: Annotation[]) {
  useEffect(() => {
    if (!map) return;
    let prevList = initial;
    let prevById = new Map(initial.map((a) => [a.id, a]));
    // The source object we last wrote to. A new or not-yet-seen source gets a
    // full setData, so data that arrived before it existed is never lost.
    let knownSource: GeoJSONSource | undefined;

    const sync = (next: Annotation[]) => {
      const source = map.getSource<GeoJSONSource>(SOURCE_ID);
      if (!source) return; // retried from the 'sourcedata' listener below
      if (source !== knownSource) {
        knownSource = source;
        void source.setData(toCollection(next));
        prevList = next;
        prevById = new Map(next.map((a) => [a.id, a]));
        return;
      }
      if (next === prevList) return;
      const nextById = new Map(next.map((a) => [a.id, a]));
      const diff: GeoJSONSourceDiff = { remove: [], add: [], update: [] };
      for (const id of prevById.keys()) if (!nextById.has(id)) diff.remove!.push(id);
      for (const a of next) {
        const old = prevById.get(a.id);
        if (!old) diff.add!.push(toFeature(a));
        else if (old !== a) {
          const f = toFeature(a);
          diff.update!.push({
            id: a.id,
            newGeometry: old.lat !== a.lat || old.lng !== a.lng ? f.geometry : undefined,
            addOrUpdateProperties: Object.entries(f.properties).map(([key, value]) => ({ key, value })),
          });
        }
      }
      const changes = diff.remove!.length + diff.add!.length + diff.update!.length;
      if (changes > MAX_DIFF) void source.setData(toCollection(next));
      else if (changes > 0) void source.updateData(diff);
      prevList = next;
      prevById = nextById;
    };

    const onSourceData = (e: { sourceId?: string }) => {
      if (e.sourceId === SOURCE_ID) sync(useAnnotations.getState().annotations);
    };
    map.on('sourcedata', onSourceData);
    // Catch anything that changed between first render and this effect.
    sync(useAnnotations.getState().annotations);
    const unsubscribe = useAnnotations.subscribe((state, prev) => {
      if (state.annotations !== prev.annotations) sync(state.annotations);
    });
    return () => {
      map.off('sourcedata', onSourceData);
      unsubscribe();
    };
  }, [map, initial]);
}

/** Debounce for the search-driven map filter (re-filtering re-lays out tiles). */
function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), ms);
    return () => window.clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

function AnnotationsLayerImpl() {
  const { current: mapRef } = useMap();
  const map = mapRef?.getMap();
  const filters = useFilters();
  const search = useDebounced(filters.search, 150);
  const hasSearch = searchTerms(search).length > 0;
  // Only needed for search; otherwise the filter works on feature properties.
  const annotationsForSearch = useAnnotations((s) => (hasSearch ? s.annotations : null));
  const selectedId = useUi((s) => s.selectedId);
  const editingId = useUi((s) => (s.draft ? (s.draft.id ?? '__new__') : null));

  const [initialData] = useState(() => toCollection(useAnnotations.getState().annotations));
  const [initialList] = useState(() => useAnnotations.getState().annotations);
  useSourceSync(map, initialList);

  // Filter expression mirrors exactly what the side panel lists.
  const visibleFilter = useMemo<FilterSpecification>(() => {
    const conds: unknown[] = [];
    if (filters.statusFilter === 'pending') conds.push(['!', ['get', 'completed']]);
    if (filters.statusFilter === 'completed') conds.push(['get', 'completed']);
    if (filters.categoryFilter.length > 0) {
      conds.push(['in', ['get', 'category'], ['literal', filters.categoryFilter]]);
    }
    if (annotationsForSearch) {
      const f = { ...filters, search };
      const terms = searchTerms(search);
      const ids = annotationsForSearch.filter((a) => matches(a, f, terms)).map((a) => a.id);
      // `match` compiles to a lookup table; `in` would scan the list per pin.
      conds.push(ids.length > 0 ? ['match', ['get', 'id'], ids, true, false] : false);
    }
    if (editingId) conds.push(['!=', ['get', 'id'], editingId]);
    return (conds.length === 0 ? true : ['all', ...conds]) as FilterSpecification;
  }, [annotationsForSearch, filters, search, editingId]);

  const pinsFilter = useMemo<FilterSpecification>(
    () =>
      (selectedId
        ? ['all', visibleFilter, ['!=', ['get', 'id'], selectedId]]
        : visibleFilter) as FilterSpecification,
    [visibleFilter, selectedId],
  );

  const selectedFilter = useMemo<FilterSpecification>(
    () =>
      (selectedId && selectedId !== editingId
        ? ['==', ['get', 'id'], selectedId]
        : ['==', ['get', 'id'], '']) as FilterSpecification,
    [selectedId, editingId],
  );

  // Pin images: register once, and again if the style ever asks for one.
  useEffect(() => {
    const map = mapRef?.getMap();
    if (!map) return;
    addAllPinImages(map);
    const onMissing = (e: { id: string }) => addPinImage(map, e.id);
    map.on('styleimagemissing', onMissing);
    return () => {
      map.off('styleimagemissing', onMissing);
    };
  }, [mapRef]);

  // Hover from the map: pointer cursor + shared hovered id.
  useEffect(() => {
    const map = mapRef?.getMap();
    if (!map) return;
    const onMove = (e: MapMouseEvent & { features?: MapGeoJSONFeature[] }) => {
      const id = e.features?.[0]?.properties?.id as string | undefined;
      if (!id) return;
      if (!useUi.getState().placing) map.getCanvas().style.cursor = 'pointer';
      useUi.getState().setHovered(id);
    };
    const onLeave = () => {
      if (!useUi.getState().placing) map.getCanvas().style.cursor = '';
      useUi.getState().setHovered(null);
    };
    for (const layer of INTERACTIVE_LAYERS) {
      map.on('mousemove', layer, onMove);
      map.on('mouseleave', layer, onLeave);
    }
    return () => {
      for (const layer of INTERACTIVE_LAYERS) {
        map.off('mousemove', layer, onMove);
        map.off('mouseleave', layer, onLeave);
      }
    };
  }, [mapRef]);

  // Hover (from map or list) -> feature-state, which drives the halo paint.
  useEffect(() => {
    const map = mapRef?.getMap();
    if (!map) return;
    let previous: string | null = null;
    const apply = (id: string | null) => {
      if (!map.getSource(SOURCE_ID)) return;
      if (previous) map.setFeatureState({ source: SOURCE_ID, id: previous }, { hover: false });
      if (id) map.setFeatureState({ source: SOURCE_ID, id }, { hover: true });
      previous = id;
    };
    apply(useUi.getState().hoveredId);
    return useUi.subscribe((s, prev) => {
      if (s.hoveredId !== prev.hoveredId) apply(s.hoveredId);
    });
  }, [mapRef]);

  return (
    <Source id={SOURCE_ID} type="geojson" data={initialData} promoteId="id">
      <Layer
        id={HALO_LAYER}
        type="circle"
        filter={visibleFilter}
        paint={{
          // A soft glow behind the pin head: same zoom scaling as icon-size,
          // shifted up from the tip (anchor) to the centre of the head.
          'circle-color': ['get', 'color'],
          'circle-blur': 0.45,
          'circle-opacity': ['case', ['boolean', ['feature-state', 'hover'], false], 0.55, 0],
          'circle-radius': [
            'interpolate',
            ['linear'],
            ['zoom'],
            8,
            ['case', ['boolean', ['feature-state', 'hover'], false], 15, 0],
            14,
            ['case', ['boolean', ['feature-state', 'hover'], false], 24, 0],
          ],
          'circle-translate': [
            'interpolate',
            ['linear'],
            ['zoom'],
            8,
            ['literal', [0, -25 * PIN_SCALE[0]]],
            11,
            ['literal', [0, -25 * PIN_SCALE[1]]],
            14,
            ['literal', [0, -25 * PIN_SCALE[2]]],
          ],
        }}
      />
      {/* Every annotation always shows at least as a dot, even when its pin
          is decluttered away at low zoom. */}
      <Layer
        id={DOT_LAYER}
        type="circle"
        filter={visibleFilter}
        paint={{
          'circle-color': ['get', 'color'],
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, 3, 12, 4, 15, 4.5],
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 8, 1, 12, 1.5],
          'circle-opacity': ['case', ['get', 'completed'], 0.6, 1],
          'circle-stroke-opacity': ['case', ['get', 'completed'], 0.6, 0.95],
        }}
      />
      <Layer
        id={PIN_LAYER}
        type="symbol"
        filter={pinsFilter}
        layout={{
          'icon-image': ['get', 'icon'],
          'icon-anchor': 'bottom',
          'icon-size': iconSize(1) as never,
          // Declutter below DECLUTTER_UNTIL_ZOOM (pending pins win); above it,
          // every pin shows even if they overlap.
          'icon-allow-overlap': ['step', ['zoom'], false, DECLUTTER_UNTIL_ZOOM, true],
          'icon-ignore-placement': ['step', ['zoom'], false, DECLUTTER_UNTIL_ZOOM, true],
          'icon-padding': 0,
          'symbol-sort-key': ['case', ['get', 'completed'], 1, 0],
        }}
        paint={{
          'icon-opacity': ['case', ['get', 'completed'], 0.72, 1],
        }}
      />
      <Layer
        id={SELECTED_LAYER}
        type="symbol"
        filter={selectedFilter}
        layout={{
          'icon-image': ['get', 'icon'],
          'icon-anchor': 'bottom',
          'icon-size': iconSize(1.3) as never,
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        }}
      />
    </Source>
  );
}

export const AnnotationsLayer = memo(AnnotationsLayerImpl);
