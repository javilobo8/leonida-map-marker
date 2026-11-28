import { memo, useEffect } from 'react';
import { Layer, Source, useMap } from 'react-map-gl/maplibre';
import type { ExpressionSpecification, MapMouseEvent } from 'maplibre-gl';
import { useUi } from '../state/ui';
import { LABEL_FONT } from '../map/config';
import { useRegions } from './data';

const SOURCE = 'regions';
const LABEL_SOURCE = 'region-labels';
const FILL_LAYER = 'regions-fill';

/** Drawing order, bottom to top: borders under everything else... */
export const REGION_SHAPE_LAYERS = [
  FILL_LAYER,
  'regions-line-hood',
  'regions-line-area',
  'regions-line-county',
  'regions-hover-line',
];
/** ...names above the easter eggs (only your own pins go on top of them). */
export const REGION_LABEL_LAYERS = ['regions-labels-hood', 'regions-labels-area', 'regions-labels-county'];

const hovered = ['boolean', ['feature-state', 'hover'], false] as ExpressionSpecification;
const HALO = 'rgba(10, 22, 33, 0.82)';
/** Built-up areas white, nature a pale green, single places a pale gold. */
const LABEL_COLOR = ['match', ['get', 'kind'], 'nature', '#e2f4cf', 'place', '#ffefc7', '#ffffff'] as ExpressionSpecification;

/**
 * Counties, areas and neighbourhoods: names on top of the map, borders kept
 * thin and soft (they are hand-drawn and only roughly follow coasts and
 * streets), and the zone under the cursor gently highlighted.
 */
function RegionsLayerImpl() {
  const { current: mapRef } = useMap();
  const doc = useRegions((s) => s.doc);
  const visible = useUi((s) => s.regionsOnMap);
  const visibility = visible ? 'visible' : 'none';

  // Highlight the most specific zone under the cursor (feature-state, so the
  // mouse never re-renders React).
  useEffect(() => {
    const map = mapRef?.getMap();
    if (!map || !doc) return;
    let current: number | null = null;
    let frame = 0;
    let point: MapMouseEvent['point'] | null = null;

    const apply = (id: number | null) => {
      if (id === current || !map.getSource(SOURCE)) return;
      if (current !== null) map.setFeatureState({ source: SOURCE, id: current }, { hover: false });
      if (id !== null) map.setFeatureState({ source: SOURCE, id }, { hover: true });
      current = id;
    };
    const update = () => {
      frame = 0;
      const ui = useUi.getState();
      if (!point || !ui.regionsOnMap || ui.placing || !map.getLayer(FILL_LAYER)) {
        apply(null);
        return;
      }
      const hits = map.queryRenderedFeatures(point, { layers: [FILL_LAYER] });
      let best: { id: number; depth: number } | null = null;
      for (const hit of hits) {
        const depth = Number(hit.properties?.depth);
        if (!best || depth > best.depth) best = { id: Number(hit.properties?.id), depth };
      }
      apply(best?.id ?? null);
    };
    const onMove = (e: MapMouseEvent) => {
      point = e.point;
      if (!frame) frame = requestAnimationFrame(update);
    };
    const onOut = () => {
      point = null;
      if (!frame) frame = requestAnimationFrame(update);
    };
    map.on('mousemove', onMove);
    map.on('mouseout', onOut);
    return () => {
      cancelAnimationFrame(frame);
      map.off('mousemove', onMove);
      map.off('mouseout', onOut);
      apply(null);
    };
  }, [mapRef, doc]);

  if (!doc) return null;

  return (
    <>
      <Source id={SOURCE} type="geojson" data={doc.regions} promoteId="id">
        <Layer
          id={FILL_LAYER}
          type="fill"
          layout={{ visibility }}
          paint={{ 'fill-color': '#ffffff', 'fill-opacity': ['case', hovered, 0.07, 0] }}
        />
        <Layer
          id="regions-line-hood"
          type="line"
          minzoom={11}
          filter={['>=', ['get', 'depth'], 3]}
          layout={{ visibility, 'line-join': 'round' }}
          paint={{
            'line-color': '#ffffff',
            'line-opacity': 0.28,
            'line-width': ['interpolate', ['linear'], ['zoom'], 11, 0.6, 15, 1.1],
            'line-dasharray': [3, 2],
          }}
        />
        <Layer
          id="regions-line-area"
          type="line"
          minzoom={9.2}
          filter={['==', ['get', 'depth'], 2]}
          layout={{ visibility, 'line-join': 'round' }}
          paint={{
            'line-color': '#ffffff',
            'line-opacity': ['interpolate', ['linear'], ['zoom'], 9.2, 0.2, 11, 0.36],
            'line-width': ['interpolate', ['linear'], ['zoom'], 9.2, 0.7, 14, 1.4],
          }}
        />
        <Layer
          id="regions-line-county"
          type="line"
          filter={['==', ['get', 'depth'], 1]}
          layout={{ visibility, 'line-join': 'round' }}
          paint={{
            'line-color': '#ffffff',
            'line-opacity': 0.5,
            'line-width': ['interpolate', ['linear'], ['zoom'], 8, 1.1, 13, 2.2],
          }}
        />
        <Layer
          id="regions-hover-line"
          type="line"
          layout={{ visibility, 'line-join': 'round' }}
          paint={{
            'line-color': '#ffffff',
            'line-opacity': ['case', hovered, 0.85, 0],
            'line-width': ['interpolate', ['linear'], ['zoom'], 8, 1.4, 14, 2.4],
          }}
        />
      </Source>
      <Source id={LABEL_SOURCE} type="geojson" data={doc.labels}>
        <Layer
          id="regions-labels-hood"
          type="symbol"
          minzoom={11}
          filter={['>=', ['get', 'depth'], 3]}
          layout={{
            visibility,
            'text-field': ['get', 'label'],
            'text-font': LABEL_FONT,
            'text-size': ['interpolate', ['linear'], ['zoom'], 11, 10, 13, 12.5, 15, 15],
            'text-letter-spacing': 0.04,
            'text-max-width': 9,
            'text-padding': 4,
          }}
          paint={{ 'text-color': LABEL_COLOR, 'text-halo-color': HALO, 'text-halo-width': 1.5, 'text-opacity': 0.92 }}
        />
        <Layer
          id="regions-labels-area"
          type="symbol"
          minzoom={9.6}
          maxzoom={14.2}
          filter={['==', ['get', 'depth'], 2]}
          layout={{
            visibility,
            'text-field': ['get', 'label'],
            'text-font': LABEL_FONT,
            'text-size': ['interpolate', ['linear'], ['zoom'], 9.6, 11, 12, 14, 14, 16],
            'text-letter-spacing': 0.05,
            'text-max-width': 9,
            'text-padding': 6,
          }}
          paint={{ 'text-color': LABEL_COLOR, 'text-halo-color': HALO, 'text-halo-width': 1.6 }}
        />
        <Layer
          id="regions-labels-county"
          type="symbol"
          maxzoom={10.6}
          filter={['==', ['get', 'depth'], 1]}
          layout={{
            visibility,
            'text-field': ['get', 'label'],
            'text-font': LABEL_FONT,
            'text-transform': 'uppercase',
            'text-size': ['interpolate', ['linear'], ['zoom'], 7.4, 12, 10, 17],
            'text-letter-spacing': 0.14,
            'text-max-width': 8,
            'text-padding': 8,
          }}
          paint={{ 'text-color': '#ffffff', 'text-halo-color': HALO, 'text-halo-width': 1.8, 'text-opacity': 0.95 }}
        />
      </Source>
    </>
  );
}

export const RegionsLayer = memo(RegionsLayerImpl);
